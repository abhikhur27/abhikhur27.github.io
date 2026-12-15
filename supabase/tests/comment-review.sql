begin;
do $$
declare cid bigint; pid bigint; fp text; result jsonb;
begin
  if has_function_privilege('anon','public.portfolio_mp_review_pending()','execute')
    or has_function_privilege('authenticated','public.portfolio_mp_review_resolve(bigint,text,text)','execute') then raise exception 'review exposed'; end if;
  if not has_function_privilege('service_role','public.portfolio_mp_review_pending()','execute') then raise exception 'worker denied'; end if;
  insert into public.portfolio_mp_comments(week_id,name,body,moderation,moderation_reason)
    values('2026-12-14','Integration fixture','Private rollback-only test','pending','test') returning id into cid;
  select item->>'fingerprint' into fp from jsonb_array_elements(public.portfolio_mp_review_pending()) item where (item->>'id')::bigint=cid;
  if fp is null then raise exception 'pending not listed'; end if;
  result:=public.portfolio_mp_review_resolve(cid,fp,'inspect');
  if result#>>'{comment,moderation}'<>'pending' then raise exception 'inspection changed state'; end if;
  result:=public.portfolio_mp_review_resolve(cid,repeat('0',64),'approve');
  if result->>'error'<>'comment_changed' then raise exception 'fingerprint not checked'; end if;
  result:=public.portfolio_mp_review_resolve(cid,fp,'approve');
  if result#>>'{comment,moderation}'<>'approved' then raise exception 'approve failed'; end if;
  if public.portfolio_mp_review_resolve(cid,fp,'approve')->>'ok'<>'true' then raise exception 'not idempotent'; end if;
  if public.portfolio_mp_review_resolve(cid,fp,'deny')->>'error'<>'already_reviewed' then raise exception 'opposite replay'; end if;
  update public.portfolio_mp_comments set moderation='pending' where id=cid;
  result:=public.portfolio_mp_review_resolve(cid,fp,'deny');
  if result#>>'{comment,moderation}'<>'hidden' or not exists(select 1 from public.portfolio_mp_comments where id=cid) then raise exception 'deny deleted or failed'; end if;
  update public.portfolio_mp_comments set moderation='pending',body='Changed after alert' where id=cid;
  if public.portfolio_mp_review_resolve(cid,fp,'approve')->>'error'<>'comment_changed' then raise exception 'stale capability allowed'; end if;
  pid:=cid;
  insert into public.portfolio_mp_comments(week_id,name,body,moderation,parent_id)
    values('2026-12-14','Reply fixture','Private rollback-only reply','pending',pid) returning id into cid;
  select item->>'fingerprint' into fp from jsonb_array_elements(public.portfolio_mp_review_pending()) item where (item->>'id')::bigint=cid;
  if public.portfolio_mp_review_resolve(cid,fp,'approve')->>'error'<>'parent_not_public' then raise exception 'unpublished parent ignored'; end if;
  if public.portfolio_mp_review_resolve(cid,fp,'deny')#>>'{comment,moderation}'<>'hidden' then raise exception 'reply denial failed'; end if;
end $$;
select 'passed: private grants, inspection, bound capability, approve, hide, idempotency, stale data and parent guards' as checks;
rollback;
