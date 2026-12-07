-- Existing closed-by-default RLS and service-only RPC access stay unchanged.
ALTER TABLE public.portfolio_mp_comments
  ADD COLUMN moderation_reason text NOT NULL DEFAULT 'existing_manual';

CREATE FUNCTION public.portfolio_mp_comment_review(p_name text,p_body text)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $review$
DECLARE s text; compact text; reason text;
BEGIN
  s := lower(normalize(coalesce(p_name,'')||' '||coalesce(p_body,''),NFKC));
  compact := regexp_replace(translate(s,'@013457$','aoieasts'),'[^a-z]','','g');
  IF p_name IS NULL OR p_body IS NULL OR length(btrim(p_body))=0 THEN reason:='invalid';
  ELSIF length(p_body)>600 THEN reason:='long_comment';
  ELSIF s ~ U&'[\200B-\200F\202A-\202E\2060-\206F\FEFF]'
    OR regexp_replace(s,E'[\t\n\r]','','g') ~ '[[:cntrl:]]' THEN reason:='hidden_characters';
  ELSIF s ~ '[<>]|&(#|lt;|gt;)' THEN reason:='markup';
  ELSIF s ~ '(https?\s*:|www\s*\.|[a-z0-9_-]+(\.[a-z0-9_-]+)*\.[a-z]{2,24}\M|\m[a-z0-9_-]+\s+dot\s+[a-z]{2,24}\M)'
    THEN reason:='link';
  ELSIF s ~ '[a-z0-9._%+-]+\s*@\s*[a-z0-9.-]+' OR s ~ '\+?[0-9][0-9 ()-]{6,}[0-9]'
    THEN reason:='contact_details';
  ELSIF lower(btrim(p_name)) ~ '^(admin|administrator|moderator|abhi|abhimanyu( khurana)?)$'
    THEN reason:='reserved_name';
  ELSIF s ~ '\m(fuck[a-z]*|shit[a-z]*|bitch[a-z]*|cunt[a-z]*|nigg[a-z]*|faggot[a-z]*|retard[a-z]*|porn[a-z]*|doxx[a-z]*)\M'
    OR compact ~ '(killyourself|killyou|nigger|faggot)' THEN reason:='flagged_language';
  ELSIF s ~ '(.)\1{7,}' THEN reason:='repetition';
  END IF;
  RETURN jsonb_build_object('moderation',CASE WHEN reason IS NULL THEN 'approved' ELSE 'pending' END,
    'reason','rules_v1:'||coalesce(reason,'clear'));
END $review$;
REVOKE ALL ON FUNCTION public.portfolio_mp_comment_review(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.portfolio_mp_comment_review(text,text) TO service_role;

-- Change only the comment insertion/receipt. Require exact anchors, rather than
-- accidentally replacing the quota, idempotency, validation or pixel paths.
DO $patch$
DECLARE source text; old_insert text; new_insert text;
BEGIN
  source:=pg_get_functiondef('public.portfolio_mp_action(text,text,text,text,text,jsonb)'::regprocedure);
  old_insert:=$old$    INSERT INTO public.portfolio_mp_comments(week_id,name,body) VALUES(p_week,btrim(p_data->>'name'),btrim(p_data->>'body')) RETURNING id INTO new_id;
    answer:=jsonb_build_object('ok',true,'commentId',new_id,'moderation','pending');$old$;
  new_insert:=$new$    answer:=public.portfolio_mp_comment_review(btrim(p_data->>'name'),btrim(p_data->>'body'));
    INSERT INTO public.portfolio_mp_comments(week_id,name,body,moderation,moderation_reason)
      VALUES(p_week,btrim(p_data->>'name'),btrim(p_data->>'body'),answer->>'moderation',answer->>'reason') RETURNING id INTO new_id;
    answer:=jsonb_build_object('ok',true,'commentId',new_id,'moderation',answer->>'moderation');$new$;
  IF strpos(source,old_insert)=0 THEN RAISE EXCEPTION 'Unexpected existing comment action; no patch applied'; END IF;
  EXECUTE replace(source,old_insert,new_insert);
END $patch$;

-- Apply the same conservative screen to still-pending legacy comments only.
-- Never override an owner's approved/hidden decision or previously reviewed row.
UPDATE public.portfolio_mp_comments c
SET moderation=public.portfolio_mp_comment_review(c.name,c.body)->>'moderation',
    moderation_reason=public.portfolio_mp_comment_review(c.name,c.body)->>'reason'
WHERE moderation='pending' AND moderation_reason='existing_manual';
