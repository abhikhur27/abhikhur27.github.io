create or replace function public.portfolio_newsletter(p_action text,p_data jsonb) returns jsonb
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
    if found and (s.state='active' or (s.state='pending' and s.requested_at>t-interval '1 hour')) then return '{"ok":true}'; end if;
    if (select count(*) from portfolio_private.newsletter_mail where kind='confirm' and created_at>t-interval '1 day')>=50
      or (select count(*) from portfolio_private.newsletter_subscribers where state<>'unsubscribed')>=100 then return '{"error":"rate_limit"}'; end if;
    insert into portfolio_private.newsletter_subscribers(id,email,state,confirm_hash,unsubscribe_hash,unsubscribe_token)
    values((p_data->>'id')::uuid,p_data->>'email','pending',p_data->>'confirm_hash',p_data->>'unsubscribe_hash',p_data->>'unsubscribe_token')
    on conflict(email) do update set state='pending',confirm_hash=excluded.confirm_hash,unsubscribe_hash=excluded.unsubscribe_hash,unsubscribe_token=excluded.unsubscribe_token,requested_at=t,confirmed_at=null
    returning * into s;
    -- Upsert retains an existing subscriber ID. Token payload uses this actual ID.
    insert into portfolio_private.newsletter_mail(subscriber_id,issue_key,kind,payload)
    values(s.id,'confirm:'||(p_data->>'confirm_hash'),'confirm',jsonb_build_object('confirm',s.id::text||'.'||(p_data->>'confirm_token'),'unsubscribe',s.id::text||'.'||s.unsubscribe_token)) on conflict do nothing;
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
