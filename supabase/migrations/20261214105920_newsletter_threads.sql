-- Additive replies; no subscriber, pixel, archive, token or moderation data changes.
ALTER TABLE public.portfolio_mp_comments ADD COLUMN parent_id bigint;
ALTER TABLE public.portfolio_mp_comments ADD CONSTRAINT portfolio_mp_comment_identity_week UNIQUE(id,week_id);
ALTER TABLE public.portfolio_mp_comments ADD CONSTRAINT portfolio_mp_comment_parent_week
  FOREIGN KEY(parent_id,week_id) REFERENCES public.portfolio_mp_comments(id,week_id);
ALTER TABLE public.portfolio_mp_comments ADD CONSTRAINT portfolio_mp_comment_parent_order
  CHECK(parent_id IS NULL OR (parent_id>0 AND parent_id<id));
CREATE INDEX portfolio_mp_comment_thread ON public.portfolio_mp_comments(week_id,parent_id,id);

-- Patch the authoritative action only if its reviewed source still matches.
-- Prior idempotency receipts, pixel timing/quota, and automatic review are preserved.
DO $patch$
DECLARE source text; old_validation text; new_validation text; old_insert text; new_insert text;
BEGIN
  source:=pg_get_functiondef('public.portfolio_mp_action(text,text,text,text,text,jsonb)'::regprocedure);
  IF md5(source)<>'08a41cf3d9d0fda866257dbfa83134ac' THEN
    RAISE EXCEPTION 'Comment action changed since review; no thread migration applied';
  END IF;
  source:=replace(source,'new_id bigint;','new_id bigint; reply_parent bigint; chain_length int; has_root boolean;');
  old_validation:=$old$    IF (SELECT count(*) FROM jsonb_object_keys(p_data))<>2 OR NOT(p_data ?& ARRAY['name','body'])
      OR jsonb_typeof(p_data->'name') IS DISTINCT FROM 'string' OR jsonb_typeof(p_data->'body') IS DISTINCT FROM 'string'
      OR char_length(btrim(p_data->>'name')) NOT BETWEEN 1 AND 40 OR char_length(btrim(p_data->>'body')) NOT BETWEEN 1 AND 1000
      OR octet_length(p_data->>'body')>4000 THEN RETURN jsonb_build_object('error','invalid_request'); END IF;$old$;
  new_validation:=$new$    IF p_data->'parentId'='null'::jsonb THEN p_data:=p_data-'parentId'; END IF;
    IF (SELECT count(*) FROM jsonb_object_keys(p_data-'parentId'))<>2 OR NOT(p_data ?& ARRAY['name','body'])
      OR jsonb_typeof(p_data->'name') IS DISTINCT FROM 'string' OR jsonb_typeof(p_data->'body') IS DISTINCT FROM 'string'
      OR char_length(btrim(p_data->>'name')) NOT BETWEEN 1 AND 40 OR char_length(btrim(p_data->>'body')) NOT BETWEEN 1 AND 1000
      OR octet_length(p_data->>'body')>4000 THEN RETURN jsonb_build_object('error','invalid_request'); END IF;
    IF p_data ? 'parentId' THEN
      IF jsonb_typeof(p_data->'parentId') IS DISTINCT FROM 'number' OR (p_data->>'parentId') !~ '^[1-9][0-9]{0,14}$'
        THEN RETURN jsonb_build_object('error','invalid_request'); END IF;
      reply_parent:=(p_data->>'parentId')::bigint;
    END IF;$new$;
  IF strpos(source,old_validation)=0 THEN RAISE EXCEPTION 'Comment validation anchor missing'; END IF;
  source:=replace(source,old_validation,new_validation);
  source:=replace(source,'  window_size:=CASE WHEN p_kind=',
    $parent$  IF p_kind='comment' AND reply_parent IS NOT NULL THEN
    WITH RECURSIVE chain AS (
      SELECT c.id,c.parent_id,1 AS steps FROM public.portfolio_mp_comments c
      WHERE c.id=reply_parent AND c.week_id=p_week AND c.moderation='approved'
      UNION ALL
      SELECT c.id,c.parent_id,p.steps+1 FROM public.portfolio_mp_comments c JOIN chain p ON c.id=p.parent_id
      WHERE c.week_id=p_week AND c.moderation='approved' AND p.steps<9
    ) SELECT count(*),coalesce(bool_or(parent_id IS NULL),false) INTO chain_length,has_root FROM chain;
    IF chain_length>8 THEN RETURN jsonb_build_object('error','thread_depth'); END IF;
    IF NOT has_root THEN RETURN jsonb_build_object('error','parent_unavailable'); END IF;
  END IF;
  window_size:=CASE WHEN p_kind=$parent$);
  source:=replace(source,$old$WHEN 'comment' THEN 3 ELSE 30$old$,$new$WHEN 'comment' THEN 40 ELSE 30$new$);
  source:=replace(source,$old$WHEN 'comment' THEN 1 ELSE 10$old$,$new$WHEN 'comment' THEN 12 ELSE 10$new$);
  old_insert:=$old$    INSERT INTO public.portfolio_mp_comments(week_id,name,body,moderation,moderation_reason)
      VALUES(p_week,btrim(p_data->>'name'),btrim(p_data->>'body'),answer->>'moderation',answer->>'reason') RETURNING id INTO new_id;
    answer:=jsonb_build_object('ok',true,'commentId',new_id,'moderation',answer->>'moderation');$old$;
  new_insert:=$new$    INSERT INTO public.portfolio_mp_comments(week_id,parent_id,name,body,moderation,moderation_reason)
      VALUES(p_week,reply_parent,btrim(p_data->>'name'),btrim(p_data->>'body'),answer->>'moderation',answer->>'reason') RETURNING id INTO new_id;
    answer:=jsonb_build_object('ok',true,'commentId',new_id,'parentId',reply_parent,'moderation',answer->>'moderation');$new$;
  IF strpos(source,old_insert)=0 THEN RAISE EXCEPTION 'Comment insert anchor missing'; END IF;
  source:=replace(source,old_insert,new_insert);
  EXECUTE source;
END $patch$;

CREATE OR REPLACE FUNCTION public.portfolio_mp_snapshot(p_week text) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path='' AS $snapshot$
 WITH RECURSIVE visible AS (
   SELECT c.id,c.parent_id,c.name,c.body,c.created_at,0 AS depth
   FROM public.portfolio_mp_comments c WHERE c.week_id=p_week AND c.moderation='approved' AND c.parent_id IS NULL
   UNION ALL
   SELECT c.id,c.parent_id,c.name,c.body,c.created_at,p.depth+1
   FROM public.portfolio_mp_comments c JOIN visible p ON c.parent_id=p.id
   WHERE c.week_id=p_week AND c.moderation='approved' AND p.depth<8
 )
 SELECT jsonb_build_object('week',w.id,'endsAt',w.ends_at,'closed',w.frozen_at IS NOT NULL OR clock_timestamp()>=w.ends_at,
 'archiveReady',w.archive IS NOT NULL,'eventCount',(SELECT count(*) FROM public.portfolio_mp_pixels WHERE week_id=w.id),
 'revision',COALESCE((SELECT max(id) FROM public.portfolio_mp_pixels WHERE week_id=w.id),0),
 'cells',COALESCE((SELECT jsonb_agg(to_jsonb(p)) FROM (SELECT DISTINCT ON(x,y) x,y,color FROM public.portfolio_mp_pixels WHERE week_id=w.id ORDER BY x,y,id DESC) p),'[]'::jsonb),
 'comments',COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) FROM
   (SELECT id,parent_id AS "parentId",name,body,extract(epoch FROM created_at)*1000 AS "createdAt",depth FROM visible ORDER BY id LIMIT 1000) c),'[]'::jsonb),
 'reactions',COALESCE((SELECT jsonb_object_agg(reaction,n) FROM (SELECT reaction,count(*) n FROM public.portfolio_mp_reactions WHERE week_id=w.id GROUP BY reaction) r),'{}'::jsonb))
 FROM public.portfolio_mp_weeks w WHERE w.id=p_week;
$snapshot$;

-- Service-only invoker access and closed-by-default RLS remain unchanged.
REVOKE ALL ON FUNCTION public.portfolio_mp_snapshot(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_mp_snapshot(text) TO service_role;
INSERT INTO public.portfolio_mp_weeks(id,starts_at,ends_at) VALUES
 ('2026-12-01','2026-12-01T00:00:00-06:00','2026-12-07T00:00:00-06:00'),
 ('2026-12-14','2026-12-14T00:00:00-06:00','2026-12-21T00:00:00-06:00') ON CONFLICT(id) DO NOTHING;
