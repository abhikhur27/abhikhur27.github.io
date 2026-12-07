-- All fixtures roll back. A pending-only implementation fails the first assertion.
BEGIN;
DO $test$
DECLARE w text := 'test-auto-moderation-' || txid_current(); result jsonb; cid bigint;
  before_count int; held jsonb; item record;
BEGIN
  INSERT INTO public.portfolio_mp_weeks(id,starts_at,ends_at)
  VALUES(w,clock_timestamp()-interval '1 hour',clock_timestamp()+interval '1 hour');
  result := public.portfolio_mp_action(w,'comment',repeat('a',64),repeat('b',64),
    'ordinary',jsonb_build_object('name','Reader','body','I liked the part about finding time to make things.'));
  ASSERT result->>'moderation' = 'approved', 'ordinary comment must be automatically approved';
  cid := (result->>'commentId')::bigint;
  ASSERT (public.portfolio_mp_snapshot(w)->'comments'->0->>'id')::bigint = cid,
    'approved comment must appear in public snapshot';
  ASSERT public.portfolio_mp_action(w,'comment',repeat('a',64),repeat('b',64),'ordinary',
    jsonb_build_object('name','Reader','body','I liked the part about finding time to make things.')) = result,
    'retry must reuse the same receipt';
  SELECT count(*) INTO before_count FROM public.portfolio_mp_comments WHERE week_id=w;
  ASSERT before_count = 1, 'retry must not duplicate a comment';
  FOR item IN SELECT * FROM (VALUES
    ('link','Reader','See https://example.com for free money.'),
    ('domain','Reader','Visit example.com'),
    ('obfuscated-link','Reader','Visit example dot com'),
    ('email','Reader','Contact me at example@example.com'),
    ('phone','Reader','Call 555-010-1234'),
    ('markup','Reader','<img src=x onerror=alert(1)>'),
    ('abuse','Reader','You should kill yourself'),
    ('obfuscated-abuse','Reader','k i l l y o u r s e l f'),
    ('repeat','Reader','aaaaaaaaaaaaaaaa'),
    ('impersonation','Admin','This is an official announcement.'),
    ('unicode-control','Reader',U&'h\200Bello'),
    ('long','Reader',repeat('A thoughtful paragraph. ',30))
  ) AS cases(label,name,body) LOOP
    held := public.portfolio_mp_action(w,'comment',encode(sha256(convert_to(item.label,'UTF8')),'hex'),
      encode(sha256(convert_to('browser-'||item.label,'UTF8')),'hex'),item.label,
      jsonb_build_object('name',item.name,'body',item.body));
    ASSERT held->>'moderation' = 'pending', 'flagged comment must wait: '||item.label;
  END LOOP;
  ASSERT jsonb_array_length(public.portfolio_mp_snapshot(w)->'comments') = 1,
    'pending comments must not leak into public snapshot';
  UPDATE public.portfolio_mp_comments SET moderation='hidden' WHERE id=cid;
  ASSERT jsonb_array_length(public.portfolio_mp_snapshot(w)->'comments') = 0,
    'owner can still hide an auto-approved comment';
  ASSERT NOT has_function_privilege('anon','public.portfolio_mp_action(text,text,text,text,text,jsonb)','EXECUTE'),
    'browser roles cannot invoke action RPC directly';
  ASSERT NOT has_table_privilege('anon','public.portfolio_mp_comments','SELECT'),
    'browser roles cannot read pending comments';
END $test$;
ROLLBACK;
SELECT 'automatic approval, holds, visibility, idempotency and permissions passed; fixtures rolled back' AS result;
