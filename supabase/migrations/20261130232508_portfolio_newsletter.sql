-- Private opt-in list. No browser role can read addresses or call the RPCs.
create table portfolio_private.newsletter_config (
  singleton boolean primary key default true check(singleton), worker_hash text not null,
  first_issue timestamptz not null default '2026-12-07 14:00:00+00'
);
create table portfolio_private.newsletter_subscribers (
  id uuid primary key, email text not null unique, state text not null check(state in ('pending','active','unsubscribed')),
  confirm_hash text not null, unsubscribe_hash text not null, unsubscribe_token text not null,
  requested_at timestamptz not null default now(), confirmed_at timestamptz
);
create table portfolio_private.newsletter_mail (
  id uuid primary key default gen_random_uuid(), subscriber_id uuid not null references portfolio_private.newsletter_subscribers(id),
  issue_key text not null, kind text not null check(kind in ('confirm','issue')), payload jsonb not null,
  state text not null default 'pending' check(state in ('pending','leased','sent','uncertain','cancelled')),
  created_at timestamptz not null default now(), leased_at timestamptz, receipt text,
  unique(subscriber_id,issue_key)
);
create table portfolio_private.newsletter_issues (
  issue_key text primary key, cutoff timestamptz not null, created_at timestamptz not null default now()
);
create table portfolio_private.newsletter_rates (
  bucket text primary key, window_at timestamptz not null, hits integer not null
);
alter table portfolio_private.newsletter_config enable row level security;
alter table portfolio_private.newsletter_subscribers enable row level security;
alter table portfolio_private.newsletter_mail enable row level security;
alter table portfolio_private.newsletter_issues enable row level security;
alter table portfolio_private.newsletter_rates enable row level security;
revoke all on portfolio_private.newsletter_config, portfolio_private.newsletter_subscribers, portfolio_private.newsletter_mail, portfolio_private.newsletter_issues, portfolio_private.newsletter_rates from public,anon,authenticated;
grant select,insert,update,delete on portfolio_private.newsletter_config, portfolio_private.newsletter_subscribers, portfolio_private.newsletter_mail, portfolio_private.newsletter_issues, portfolio_private.newsletter_rates to service_role;

create function public.portfolio_newsletter(p_action text,p_data jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare s portfolio_private.newsletter_subscribers; n integer; t timestamptz:=now(); v_bucket text;
begin
  perform pg_advisory_xact_lock(72861130);
  if p_action='subscribe' then
    -- Per-network HMAC buckets, per-address cooldown, global confirmation budget.
    delete from portfolio_private.newsletter_rates where window_at<t-interval '2 days';
    foreach v_bucket in array array['network:'||(p_data->>'network'),'global'] loop
      insert into portfolio_private.newsletter_rates(bucket,window_at,hits) values(v_bucket,date_trunc('hour',t),1)
      on conflict on constraint newsletter_rates_pkey do update set hits=case when newsletter_rates.window_at=date_trunc('hour',t) then newsletter_rates.hits+1 else 1 end,window_at=date_trunc('hour',t);
      select hits into n from portfolio_private.newsletter_rates r where r.bucket=v_bucket;
      if n>(case when v_bucket='global' then 20 else 3 end) then return '{"error":"rate_limit"}'; end if;
    end loop;
    select * into s from portfolio_private.newsletter_subscribers where email=p_data->>'email';
    if found and (s.state='active' or s.requested_at>t-interval '1 day') then return '{"ok":true}'; end if;
    if (select count(*) from portfolio_private.newsletter_mail where kind='confirm' and created_at>t-interval '1 day')>=50
      or (select count(*) from portfolio_private.newsletter_subscribers where state<>'unsubscribed')>=100 then return '{"error":"rate_limit"}'; end if;
    insert into portfolio_private.newsletter_subscribers(id,email,state,confirm_hash,unsubscribe_hash,unsubscribe_token)
    values((p_data->>'id')::uuid,p_data->>'email','pending',p_data->>'confirm_hash',p_data->>'unsubscribe_hash',p_data->>'unsubscribe_token')
    on conflict(email) do update set state='pending',confirm_hash=excluded.confirm_hash,unsubscribe_hash=excluded.unsubscribe_hash,unsubscribe_token=excluded.unsubscribe_token,requested_at=t,confirmed_at=null
    returning * into s;
    -- Upsert retains an existing subscriber ID. Token payload uses this actual ID.
    insert into portfolio_private.newsletter_mail(subscriber_id,issue_key,kind,payload)
    values(s.id,'confirm:'||t::date::text,'confirm',jsonb_build_object('confirm',s.id::text||'.'||(p_data->>'confirm_token'),'unsubscribe',s.id::text||'.'||s.unsubscribe_token)) on conflict do nothing;
    return '{"ok":true}';
  elsif p_action='confirm' then
    update portfolio_private.newsletter_subscribers set state='active',confirmed_at=t
      where id=(p_data->>'id')::uuid and confirm_hash=p_data->>'hash' and state='pending' and requested_at>t-interval '1 day';
    if not found then
      if not exists(select 1 from portfolio_private.newsletter_subscribers where id=(p_data->>'id')::uuid and confirm_hash=p_data->>'hash' and state='active') then return '{"error":"invalid_link"}'; end if;
    end if;
    return '{"ok":true}';
  elsif p_action='unsubscribe' then
    update portfolio_private.newsletter_subscribers set state='unsubscribed' where id=(p_data->>'id')::uuid and unsubscribe_hash=p_data->>'hash';
    if not found then return '{"error":"invalid_link"}'; end if;
    update portfolio_private.newsletter_mail set state='cancelled',payload='{}' where subscriber_id=(p_data->>'id')::uuid and state='pending';
    return '{"ok":true}';
  end if;
  return '{"error":"invalid_action"}';
end; $$;
revoke all on function public.portfolio_newsletter(text,jsonb) from public,anon,authenticated;
grant execute on function public.portfolio_newsletter(text,jsonb) to service_role;

create function public.portfolio_newsletter_worker(p_key text,p_action text,p_data jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare n integer; cutoff_at timestamptz; mail_row portfolio_private.newsletter_mail;
begin
  if not exists(select 1 from portfolio_private.newsletter_config where worker_hash=p_key) then return '{"error":"unauthorized"}'; end if;
  perform pg_advisory_xact_lock(72861130);
  if p_action='status' then
    return jsonb_build_object('ok',true,'active',(select count(*) from portfolio_private.newsletter_subscribers where state='active'),'pending',(select count(*) from portfolio_private.newsletter_mail where state='pending'),'uncertain',(select count(*) from portfolio_private.newsletter_mail where state='uncertain'));
  elsif p_action='issue' then
    cutoff_at:=(p_data->>'cutoff')::timestamptz;
    if cutoff_at>now() or cutoff_at<(select first_issue from portfolio_private.newsletter_config) then return '{"ok":true,"queued":0}'; end if;
    insert into portfolio_private.newsletter_issues(issue_key,cutoff) values(p_data->>'id',cutoff_at) on conflict do nothing;
    if not found then return '{"ok":true,"queued":0}'; end if;
    insert into portfolio_private.newsletter_mail(subscriber_id,issue_key,kind,payload)
      select id,p_data->>'id','issue',jsonb_build_object('subject',p_data->>'subject','body',p_data->>'body','unsubscribe',id::text||'.'||unsubscribe_token)
      from portfolio_private.newsletter_subscribers where state='active' and confirmed_at<=cutoff_at;
    get diagnostics n = row_count;
    return jsonb_build_object('ok',true,'queued',n);
  elsif p_action='claim' then
    -- An expired send lease is uncertain, not a reason to send again.
    update portfolio_private.newsletter_mail set state='uncertain' where state='leased' and leased_at<now()-interval '10 minutes';
    if (select count(*) from portfolio_private.newsletter_mail where leased_at>now()-interval '1 day')>=100 then return '{"ok":true,"mail":null}'; end if;
    update portfolio_private.newsletter_mail m set state='cancelled',payload='{}' from portfolio_private.newsletter_subscribers s
      where m.subscriber_id=s.id and m.state='pending' and ((m.kind='issue' and s.state<>'active') or (m.kind='confirm' and (s.state<>'pending' or s.requested_at<now()-interval '1 day')));
    select * into mail_row from portfolio_private.newsletter_mail where state='pending' order by created_at,id limit 1 for update skip locked;
    if not found then return '{"ok":true,"mail":null}'; end if;
    update portfolio_private.newsletter_mail set state='leased',leased_at=now() where id=mail_row.id;
    return jsonb_build_object('ok',true,'mail',jsonb_build_object('id',mail_row.id,'kind',mail_row.kind,'payload',mail_row.payload,'email',(select email from portfolio_private.newsletter_subscribers where id=mail_row.subscriber_id)));
  elsif p_action='preflight' then
    return jsonb_build_object('ok',true,'allowed',exists(select 1 from portfolio_private.newsletter_mail m join portfolio_private.newsletter_subscribers s on s.id=m.subscriber_id
      where m.id=(p_data->>'id')::uuid and m.state='leased' and m.leased_at>now()-interval '10 minutes' and ((m.kind='issue' and s.state='active') or (m.kind='confirm' and s.state='pending' and s.requested_at>now()-interval '1 day'))));
  elsif p_action='ack' then
    update portfolio_private.newsletter_mail set state=case when coalesce(p_data->>'receipt','')<>'' then 'sent' else 'uncertain' end,receipt=nullif(p_data->>'receipt',''),payload=case when coalesce(p_data->>'receipt','')<>'' then '{}'::jsonb else payload end
      where id=(p_data->>'id')::uuid and state in ('leased','uncertain');
    return jsonb_build_object('ok',found);
  end if;
  return '{"error":"invalid_action"}';
end; $$;
revoke all on function public.portfolio_newsletter_worker(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.portfolio_newsletter_worker(text,text,jsonb) to service_role;
