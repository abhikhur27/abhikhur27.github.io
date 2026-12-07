-- Additive multiplayer schema; existing newsletter and visitor services untouched.
-- New multiplayer objects only; no existing newsletter/visitor tables are changed.
-- Treat this as a reviewed query candidate, not fabricated migration history.
CREATE TABLE public.portfolio_mp_weeks (
  id text PRIMARY KEY, starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  frozen_at timestamptz, archive bytea, archive_sha text,
  CHECK(ends_at>starts_at), CHECK(octet_length(archive)<=200000)
);
CREATE TABLE public.portfolio_mp_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  week_id text NOT NULL REFERENCES public.portfolio_mp_weeks,
  kind text NOT NULL CHECK(kind IN ('pixel','comment','reaction')),
  network_hash text NOT NULL CHECK(network_hash ~ '^[0-9a-f]{64}$'),
  browser_hash text NOT NULL CHECK(browser_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX portfolio_mp_rate_network ON public.portfolio_mp_activity(week_id,kind,network_hash,created_at);
CREATE INDEX portfolio_mp_rate_browser ON public.portfolio_mp_activity(week_id,kind,browser_hash,created_at);
CREATE TABLE public.portfolio_mp_requests (
  week_id text NOT NULL REFERENCES public.portfolio_mp_weeks,
  browser_hash text NOT NULL, request_id text NOT NULL, request_hash text NOT NULL,
  response jsonb NOT NULL, PRIMARY KEY(week_id,browser_hash,request_id)
);
CREATE TABLE public.portfolio_mp_pixels (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  week_id text NOT NULL REFERENCES public.portfolio_mp_weeks,
  x smallint NOT NULL CHECK(x BETWEEN 0 AND 31), y smallint NOT NULL CHECK(y BETWEEN 0 AND 31),
  color smallint NOT NULL CHECK(color IN (0,1)), created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX portfolio_mp_history ON public.portfolio_mp_pixels(week_id,id);
CREATE TABLE public.portfolio_mp_comments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  week_id text NOT NULL REFERENCES public.portfolio_mp_weeks,
  name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 40),
  body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 1000 AND octet_length(body)<=4000),
  moderation text NOT NULL DEFAULT 'pending' CHECK(moderation IN ('pending','approved','hidden')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE public.portfolio_mp_reactions (
  week_id text NOT NULL REFERENCES public.portfolio_mp_weeks,
  browser_hash text NOT NULL CHECK(browser_hash ~ '^[0-9a-f]{64}$'),
  reaction text NOT NULL CHECK(reaction IN ('love','insight','curious')),
  PRIMARY KEY(week_id,browser_hash)
);

-- RLS with no policies denies every browser role. Explicit grants are revoked too.
DO $$DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['weeks','activity','requests','pixels','comments','reactions'] LOOP
    EXECUTE format('ALTER TABLE public.portfolio_mp_%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL ON TABLE public.portfolio_mp_%I FROM PUBLIC,anon,authenticated',t);
    EXECUTE format('GRANT SELECT,INSERT,UPDATE ON TABLE public.portfolio_mp_%I TO service_role',t);
  END LOOP;
END$$;
GRANT USAGE,SELECT ON SEQUENCE public.portfolio_mp_activity_id_seq,public.portfolio_mp_pixels_id_seq,public.portfolio_mp_comments_id_seq TO service_role;
REVOKE ALL ON SEQUENCE public.portfolio_mp_activity_id_seq,public.portfolio_mp_pixels_id_seq,public.portfolio_mp_comments_id_seq FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.portfolio_mp_action(p_week text,p_kind text,p_network text,p_browser text,p_request text,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w public.portfolio_mp_weeks; prior public.portfolio_mp_requests;
  stamp timestamptz; window_size interval; net_limit int; browser_limit int;
  nc int;bc int;oldest timestamptz;total int;cap int;digest text;answer jsonb;new_id bigint;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('pixel','comment','reaction') OR COALESCE(p_network,'') !~ '^[0-9a-f]{64}$' OR COALESCE(p_browser,'') !~ '^[0-9a-f]{64}$'
      OR COALESCE(p_request,'') !~ '^[a-zA-Z0-9_-]{1,64}$' OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN RETURN jsonb_build_object('error','invalid_request'); END IF;
  IF p_kind='comment' THEN
    IF jsonb_typeof(p_data->'name')='string' THEN p_data:=jsonb_set(p_data,'{name}',to_jsonb(COALESCE(NULLIF(normalize(btrim(p_data->>'name'),NFC),''),'Anonymous'))); END IF;
    IF jsonb_typeof(p_data->'body')='string' THEN p_data:=jsonb_set(p_data,'{body}',to_jsonb(normalize(btrim(p_data->>'body'),NFC))); END IF;
  END IF;
  IF p_kind='pixel' THEN
    IF (SELECT count(*) FROM jsonb_object_keys(p_data))<>3 OR NOT(p_data ?& ARRAY['x','y','color'])
      OR jsonb_typeof(p_data->'x') IS DISTINCT FROM 'number' OR jsonb_typeof(p_data->'y') IS DISTINCT FROM 'number' OR jsonb_typeof(p_data->'color') IS DISTINCT FROM 'number'
      OR (p_data->>'x') !~ '^[0-9]{1,2}$' OR (p_data->>'y') !~ '^[0-9]{1,2}$' OR (p_data->>'color') !~ '^[01]$' THEN RETURN jsonb_build_object('error','invalid_request'); END IF;
    IF (p_data->>'x')::int>31 OR (p_data->>'y')::int>31 THEN RETURN jsonb_build_object('error','invalid_request'); END IF;
  ELSIF p_kind='comment' THEN
    IF (SELECT count(*) FROM jsonb_object_keys(p_data))<>2 OR NOT(p_data ?& ARRAY['name','body'])
      OR jsonb_typeof(p_data->'name') IS DISTINCT FROM 'string' OR jsonb_typeof(p_data->'body') IS DISTINCT FROM 'string'
      OR char_length(btrim(p_data->>'name')) NOT BETWEEN 1 AND 40 OR char_length(btrim(p_data->>'body')) NOT BETWEEN 1 AND 1000
      OR octet_length(p_data->>'body')>4000 THEN RETURN jsonb_build_object('error','invalid_request'); END IF;
  ELSE
    IF (SELECT count(*) FROM jsonb_object_keys(p_data))<>1 OR NOT(p_data ? 'reaction') OR jsonb_typeof(p_data->'reaction') IS DISTINCT FROM 'string' OR COALESCE(p_data->>'reaction','') NOT IN ('love','insight','curious') THEN RETURN jsonb_build_object('error','invalid_request'); END IF;
  END IF;
  -- The authoritative per-week row lock serializes checks plus writes across every
  -- edge instance. No precomputed read result authorizes an insert.
  SELECT * INTO w FROM public.portfolio_mp_weeks WHERE id=p_week FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','unknown_week'); END IF;
  stamp:=clock_timestamp();
  IF p_kind='pixel' AND (w.frozen_at IS NOT NULL OR stamp>=w.ends_at OR stamp<w.starts_at) THEN RETURN jsonb_build_object('error','week_closed'); END IF;
  digest:=encode(sha256(convert_to(p_kind||p_data::text,'UTF8')),'hex');
  SELECT * INTO prior FROM public.portfolio_mp_requests WHERE week_id=p_week AND browser_hash=p_browser AND request_id=p_request;
  IF FOUND THEN
    IF prior.request_hash=digest THEN RETURN prior.response; END IF;
    RETURN jsonb_build_object('error','idempotency_conflict');
  END IF;
  window_size:=CASE WHEN p_kind='comment' THEN interval '10 minutes' ELSE interval '1 minute' END;
  net_limit:=CASE p_kind WHEN 'pixel' THEN 10 WHEN 'comment' THEN 3 ELSE 30 END;
  browser_limit:=CASE p_kind WHEN 'pixel' THEN 10 WHEN 'comment' THEN 1 ELSE 10 END;
  SELECT count(*) FILTER(WHERE network_hash=p_network),count(*) FILTER(WHERE browser_hash=p_browser),min(created_at)
    INTO nc,bc,oldest FROM public.portfolio_mp_activity
    WHERE week_id=p_week AND kind=p_kind AND created_at>stamp-window_size AND (network_hash=p_network OR browser_hash=p_browser);
  IF nc>=net_limit OR bc>=browser_limit THEN RETURN jsonb_build_object('error','rate_limit','retryAfter',greatest(1,ceil(extract(epoch FROM oldest+window_size-stamp)))); END IF;
  SELECT count(*) INTO total FROM public.portfolio_mp_activity WHERE week_id=p_week AND kind=p_kind;
  cap:=CASE p_kind WHEN 'pixel' THEN 50000 WHEN 'comment' THEN 1000 ELSE 10000 END;
  IF total>=cap THEN RETURN jsonb_build_object('error','week_capacity'); END IF;
  IF p_kind='pixel' THEN
    INSERT INTO public.portfolio_mp_pixels(week_id,x,y,color) VALUES(p_week,(p_data->>'x')::smallint,(p_data->>'y')::smallint,(p_data->>'color')::smallint) RETURNING id INTO new_id;
    answer:=jsonb_build_object('ok',true,'eventId',new_id,'remaining',greatest(0,9-greatest(nc,bc)));
  ELSIF p_kind='comment' THEN
    INSERT INTO public.portfolio_mp_comments(week_id,name,body) VALUES(p_week,btrim(p_data->>'name'),btrim(p_data->>'body')) RETURNING id INTO new_id;
    answer:=jsonb_build_object('ok',true,'commentId',new_id,'moderation','pending');
  ELSE
    INSERT INTO public.portfolio_mp_reactions VALUES(p_week,p_browser,p_data->>'reaction') ON CONFLICT(week_id,browser_hash) DO UPDATE SET reaction=excluded.reaction;
    answer:=jsonb_build_object('ok',true,'reaction',p_data->>'reaction');
  END IF;
  INSERT INTO public.portfolio_mp_activity(week_id,kind,network_hash,browser_hash,created_at) VALUES(p_week,p_kind,p_network,p_browser,stamp);
  INSERT INTO public.portfolio_mp_requests VALUES(p_week,p_browser,p_request,digest,answer);
  RETURN answer;
END$$;

CREATE FUNCTION public.portfolio_mp_snapshot(p_week text) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('week',w.id,'endsAt',w.ends_at,'closed',w.frozen_at IS NOT NULL OR clock_timestamp()>=w.ends_at,
 'archiveReady',w.archive IS NOT NULL,'eventCount',(SELECT count(*) FROM public.portfolio_mp_pixels WHERE week_id=w.id),
 'revision',COALESCE((SELECT max(id) FROM public.portfolio_mp_pixels WHERE week_id=w.id),0),
 'cells',COALESCE((SELECT jsonb_agg(to_jsonb(p)) FROM (SELECT DISTINCT ON(x,y) x,y,color FROM public.portfolio_mp_pixels WHERE week_id=w.id ORDER BY x,y,id DESC) p),'[]'::jsonb),
 'comments',COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM (SELECT id,name,body,extract(epoch FROM created_at)*1000 AS "createdAt" FROM public.portfolio_mp_comments WHERE week_id=w.id AND moderation='approved' ORDER BY id DESC LIMIT 100) c),'[]'::jsonb),
 'reactions',COALESCE((SELECT jsonb_object_agg(reaction,n) FROM (SELECT reaction,count(*) n FROM public.portfolio_mp_reactions WHERE week_id=w.id GROUP BY reaction) r),'{}'::jsonb))
 FROM public.portfolio_mp_weeks w WHERE w.id=p_week;
$$;
CREATE FUNCTION public.portfolio_mp_rate(p_week text,p_network text,p_browser text) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('remaining',greatest(0,10-greatest(count(*) FILTER(WHERE network_hash=p_network),count(*) FILTER(WHERE browser_hash=p_browser))),'limit',10,'windowSeconds',60)
 FROM public.portfolio_mp_activity WHERE week_id=p_week AND kind='pixel' AND created_at>clock_timestamp()-interval '1 minute' AND(network_hash=p_network OR browser_hash=p_browser);
$$;
CREATE FUNCTION public.portfolio_mp_history(p_week text) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('events',COALESCE(jsonb_agg(jsonb_build_object('x',x,'y',y,'color',color) ORDER BY id),'[]'::jsonb),'eventCount',count(*),'revision',COALESCE(max(id),0))
 FROM (SELECT id,x,y,color FROM public.portfolio_mp_pixels WHERE week_id=p_week ORDER BY id LIMIT 50000) p;
$$;
CREATE FUNCTION public.portfolio_mp_freeze(p_week text,p_gif text,p_sha text,p_count int,p_revision bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w public.portfolio_mp_weeks; image bytea; n bigint; rev bigint;
BEGIN
 SELECT * INTO w FROM public.portfolio_mp_weeks WHERE id=p_week FOR UPDATE;
 IF NOT FOUND OR clock_timestamp()<w.ends_at THEN RETURN jsonb_build_object('error','week_not_ended'); END IF;
 IF w.archive IS NOT NULL THEN RETURN jsonb_build_object('ok',true,'sha256',w.archive_sha); END IF;
 IF p_gif IS NULL OR length(p_gif)>270000 OR COALESCE(p_sha,'') !~ '^[0-9a-f]{64}$' OR p_count IS NULL OR p_revision IS NULL THEN RETURN jsonb_build_object('error','invalid_archive'); END IF;
 image:=decode(p_gif,'base64');
 SELECT count(*),COALESCE(max(id),0) INTO n,rev FROM public.portfolio_mp_pixels WHERE week_id=p_week;
 IF n<>p_count OR rev<>p_revision OR n>50000 OR octet_length(image)>200000 OR octet_length(image)<14
  OR substring(image FROM 1 FOR 6)<>convert_to('GIF89a','UTF8') OR get_byte(image,6)<>32 OR get_byte(image,7)<>0 OR get_byte(image,8)<>32 OR get_byte(image,9)<>0
  OR encode(sha256(image),'hex')<>p_sha THEN RETURN jsonb_build_object('error','archive_snapshot_changed'); END IF;
 UPDATE public.portfolio_mp_weeks SET frozen_at=clock_timestamp(),archive=image,archive_sha=p_sha WHERE id=p_week;
 RETURN jsonb_build_object('ok',true,'sha256',p_sha);
END$$;
CREATE FUNCTION public.portfolio_mp_archive(p_week text) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN archive IS NULL THEN NULL ELSE jsonb_build_object('gif',encode(archive,'base64'),'sha256',archive_sha) END FROM public.portfolio_mp_weeks WHERE id=p_week;
$$;
REVOKE ALL ON FUNCTION public.portfolio_mp_action(text,text,text,text,text,jsonb),public.portfolio_mp_snapshot(text),public.portfolio_mp_rate(text,text,text),public.portfolio_mp_history(text),public.portfolio_mp_freeze(text,text,text,int,bigint),public.portfolio_mp_archive(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_mp_action(text,text,text,text,text,jsonb),public.portfolio_mp_snapshot(text),public.portfolio_mp_rate(text,text,text),public.portfolio_mp_history(text),public.portfolio_mp_freeze(text,text,text,int,bigint),public.portfolio_mp_archive(text) TO service_role;
INSERT INTO public.portfolio_mp_weeks(id,starts_at,ends_at) VALUES('2026-12-07','2026-12-07T00:00:00-06:00','2026-12-14T00:00:00-06:00');
