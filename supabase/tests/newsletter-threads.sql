BEGIN;
INSERT INTO public.portfolio_mp_weeks(id,starts_at,ends_at) VALUES
('qa-thread-20261214','2026-12-01Z','2026-12-21Z'),('qa-thread-other','2026-12-01Z','2026-12-21Z');
DO $test$
DECLARE root jsonb; reply jsonb; result jsonb; snapshot jsonb; parent bigint; i int;
BEGIN
 root:=public.portfolio_mp_action('qa-thread-20261214','comment',repeat('a',64),repeat('b',64),'root-1','{"name":"Thread check","body":"Root"}'::jsonb);
 ASSERT root->>'ok'='true','Root not accepted';
 reply:=public.portfolio_mp_action('qa-thread-20261214','comment',repeat('a',64),repeat('b',64),'reply-1',jsonb_build_object('name','Thread check','body','Reply','parentId',(root->>'commentId')::bigint));
 ASSERT reply->>'ok'='true','Reply not accepted';
 ASSERT reply->>'parentId'=root->>'commentId','Reply parent not saved';
 result:=public.portfolio_mp_action('qa-thread-20261214','comment',repeat('a',64),repeat('b',64),'reply-1',jsonb_build_object('name','Thread check','body','Reply','parentId',(root->>'commentId')::bigint));
 ASSERT result=reply,'Retry changed receipt';
 ASSERT (SELECT count(*) FROM public.portfolio_mp_comments WHERE week_id='qa-thread-20261214')=2,'Retry duplicated comment';
 result:=public.portfolio_mp_action('qa-thread-20261214','comment',repeat('a',64),repeat('b',64),'reply-1',jsonb_build_object('name','Thread check','body','Reply','parentId',(reply->>'commentId')::bigint));
 ASSERT result->>'error'='idempotency_conflict','Changed retry was accepted';
 result:=public.portfolio_mp_action('qa-thread-other','comment',repeat('a',64),repeat('b',64),'cross-week',jsonb_build_object('name','Thread check','body','Reply','parentId',(root->>'commentId')::bigint));
 ASSERT result->>'error'='parent_unavailable','Unrelated issue parent was accepted';
 result:=public.portfolio_mp_action('qa-thread-20261214','comment',repeat('a',64),repeat('b',64),'pending-1',jsonb_build_object('name','Thread check','body','https://example.test','parentId',(root->>'commentId')::bigint));
 ASSERT result->>'moderation'='pending','Reply skipped existing review filter';
 snapshot:=public.portfolio_mp_snapshot('qa-thread-20261214');
 ASSERT jsonb_array_length(snapshot->'comments')=2,'Pending reply is public';
 ASSERT snapshot->'comments'->1->>'parentId'=root->>'commentId','Snapshot lost thread relation';
 UPDATE public.portfolio_mp_comments SET moderation='hidden' WHERE id=(root->>'commentId')::bigint;
 ASSERT jsonb_array_length(public.portfolio_mp_snapshot('qa-thread-20261214')->'comments')=0,'Hidden root left public descendants';
 UPDATE public.portfolio_mp_comments SET moderation='approved' WHERE id=(root->>'commentId')::bigint;
 parent:=(reply->>'commentId')::bigint;
 FOR i IN 2..8 LOOP
   result:=public.portfolio_mp_action('qa-thread-20261214','comment',repeat('a',64),repeat('b',64),'depth-'||i,jsonb_build_object('name','Thread check','body','Another reply','parentId',parent));
   ASSERT result->>'ok'='true','Valid reply depth failed';parent:=(result->>'commentId')::bigint;
 END LOOP;
 result:=public.portfolio_mp_action('qa-thread-20261214','comment',repeat('a',64),repeat('b',64),'depth-9',jsonb_build_object('name','Thread check','body','Too deep','parentId',parent));
 ASSERT result->>'error'='thread_depth','Unbounded nesting accepted';
 FOR i IN 1..12 LOOP
   result:=public.portfolio_mp_action('qa-thread-20261214','comment',repeat('c',64),repeat('d',64),'conversation-'||i,'{"name":"Second reader","body":"A thought"}'::jsonb);
   ASSERT result->>'ok'='true','Normal conversation allowance failed';
 END LOOP;
 result:=public.portfolio_mp_action('qa-thread-20261214','comment',repeat('c',64),repeat('d',64),'conversation-13','{"name":"Second reader","body":"A thought"}'::jsonb);
 ASSERT result->>'error'='rate_limit','Conversation allowance unbounded';
 ASSERT NOT (SELECT prosecdef FROM pg_proc WHERE oid='public.portfolio_mp_snapshot(text)'::regprocedure),'Snapshot privilege changed';
END $test$;

ROLLBACK;
