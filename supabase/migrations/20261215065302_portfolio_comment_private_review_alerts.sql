-- Private RPCs only. Existing public comment policies and RLS are unchanged.
create or replace function public.portfolio_mp_review_pending()
returns jsonb language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(item order by created_at,id),'[]'::jsonb) from (
    select c.created_at,c.id,jsonb_build_object(
      'id',c.id,'week',c.week_id,'name',c.name,'body',c.body,
      'parentId',c.parent_id,'reason',c.moderation_reason,'createdAt',c.created_at,
      'fingerprint',encode(sha256(convert_to(jsonb_build_array(c.id,c.week_id,c.name,c.body,c.parent_id,c.created_at)::text,'UTF8')),'hex')
    ) item from public.portfolio_mp_comments c where c.moderation='pending'
    order by c.created_at,c.id limit 100
  ) pending;
$$;

create or replace function public.portfolio_mp_review_resolve(p_id bigint,p_fingerprint text,p_decision text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare c public.portfolio_mp_comments; actual text; target text; blocked boolean;
begin
  if p_decision not in ('inspect','approve','deny') or p_decision is null then
    return jsonb_build_object('error','decision');
  end if;
  select * into c from public.portfolio_mp_comments where id=p_id for update;
  if not found then return jsonb_build_object('error','missing'); end if;
  actual:=encode(sha256(convert_to(jsonb_build_array(c.id,c.week_id,c.name,c.body,c.parent_id,c.created_at)::text,'UTF8')),'hex');
  if actual is distinct from p_fingerprint then return jsonb_build_object('error','comment_changed'); end if;
  with recursive ancestors as (
    select id,parent_id,moderation,1 as depth from public.portfolio_mp_comments where id=c.parent_id
    union all
    select p.id,p.parent_id,p.moderation,a.depth+1 from public.portfolio_mp_comments p join ancestors a on p.id=a.parent_id where a.depth<9
  ) select exists(select 1 from ancestors where moderation<>'approved' or depth>8) into blocked;
  if c.parent_id is not null and not exists(select 1 from public.portfolio_mp_comments where id=c.parent_id) then blocked:=true; end if;
  if p_decision<>'inspect' then
    target:=case when p_decision='approve' then 'approved' else 'hidden' end;
    if c.moderation=target then null; -- Safe same-decision replay.
    elsif c.moderation<>'pending' then return jsonb_build_object('error','already_reviewed');
    elsif p_decision='approve' and blocked then return jsonb_build_object('error','parent_not_public');
    else
      update public.portfolio_mp_comments set moderation=target,moderation_reason='owner:private_review_link' where id=c.id;
      c.moderation:=target;
    end if;
  end if;
  return jsonb_build_object('ok',true,'comment',jsonb_build_object(
    'id',c.id,'week',c.week_id,'name',c.name,'body',c.body,'parentId',c.parent_id,
    'reason',c.moderation_reason,'createdAt',c.created_at,'moderation',c.moderation,
    'parentBlocked',blocked
  ));
end;
$$;
revoke all on function public.portfolio_mp_review_pending() from public,anon,authenticated;
revoke all on function public.portfolio_mp_review_resolve(bigint,text,text) from public,anon,authenticated;
grant execute on function public.portfolio_mp_review_pending() to service_role;
grant execute on function public.portfolio_mp_review_resolve(bigint,text,text) to service_role;
