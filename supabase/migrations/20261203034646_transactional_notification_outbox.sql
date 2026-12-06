begin;

create table electroshop_private.notification_consent (
  order_id uuid primary key references electroshop_private.orders(id),
  consent_version text not null check (consent_version ~ '^[A-Za-z0-9._-]{1,64}$'),
  recorded_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz
);
create table electroshop_private.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references electroshop_private.orders(id),
  event text not null check (event in ('order_received','payment_pending','payment_approved','payment_rejected','order_cancelled',
    'preparing','ready_pickup','dispatched','tracking_available','delivered','delivery_exception','refund_verified','partial_refund_verified')),
  channel text not null check (channel in ('email','whatsapp')),
  version integer not null default 1 check (version>0),
  payload jsonb not null,
  status text not null default 'queued' check (status in ('queued','processing','accepted','delivered','bounced','failed','ambiguous')),
  attempt_count integer not null default 0 check (attempt_count between 0 and 8),
  next_attempt_at timestamptz not null default clock_timestamp(),
  lease uuid, lease_until timestamptz,
  provider text check (provider in ('mock','resend','meta')),
  provider_id text check (provider_id ~ '^[A-Za-z0-9._=+:/-]{1,200}$'),
  provider_observed_at timestamptz,
  failure text,
  created_at timestamptz not null default clock_timestamp(),
  processed_at timestamptz,
  unique (order_id,event,channel,version), unique (provider,provider_id),
  check ((status='processing')=(lease is not null and lease_until is not null))
);
create index notification_due on electroshop_private.notification_outbox(channel,next_attempt_at,id) where status='queued';
create index notification_leases on electroshop_private.notification_outbox(lease_until) where status='processing';
create index notification_recent on electroshop_private.notification_outbox(created_at desc,id);
create table electroshop_private.notification_attempts (
  id bigint generated always as identity primary key,
  notification_id uuid not null references electroshop_private.notification_outbox(id),
  action text not null check (action in ('claimed','accepted','queued','failed','ambiguous','manual_retry','provider_event')),
  attempt integer not null,
  actor uuid,
  failure text,
  occurred_at timestamptz not null default clock_timestamp()
);
create index notification_attempt_history on electroshop_private.notification_attempts(notification_id,id desc);
create table electroshop_private.notification_provider_events (
  provider text not null check (provider in ('resend','meta')),
  event_id text not null,
  provider_id text not null,
  status text not null check (status in ('accepted','delivered','bounced','failed')),
  observed_at timestamptz not null,
  primary key (provider,event_id)
);
create index notification_provider_match on electroshop_private.notification_provider_events(provider,provider_id,observed_at desc);
create table electroshop_private.notification_projection_retry (
  audit_id bigint primary key references electroshop_private.commercial_audit(id)
);
create table electroshop_private.notification_payment_state (
  order_id uuid primary key references electroshop_private.orders(id),
  state text not null,
  audit_id bigint not null
);
insert into electroshop_private.notification_payment_state(order_id,state,audit_id)
  select id,payment_state,0 from electroshop_private.orders;
do $$
declare relation text;
begin
  foreach relation in array array['notification_consent','notification_outbox','notification_attempts','notification_provider_events',
    'notification_projection_retry','notification_payment_state'] loop
    execute format('alter table electroshop_private.%I enable row level security',relation);
    execute format('revoke all on electroshop_private.%I from public,anon,authenticated,service_role',relation);
  end loop;
end $$;

create function electroshop_private.project_notification(a electroshop_private.commercial_audit)
returns void language plpgsql set search_path='' as $$
declare o electroshop_private.orders; kind text; guide text; value jsonb;
begin
  if a.order_id is null then return; end if;
  select * into strict o from electroshop_private.orders where id=a.order_id;
  if a.action='payment_observed' then
    if a.detail->>'payment' is distinct from a.detail->>'status' then return; end if;
    insert into electroshop_private.notification_payment_state(order_id,state,audit_id) values(o.id,a.detail->>'payment',a.id)
      on conflict(order_id) do update set state=excluded.state,audit_id=excluded.audit_id
      where notification_payment_state.state<>excluded.state and notification_payment_state.audit_id<excluded.audit_id;
    if not found then return; end if;
  end if;
  kind:=case
    when a.action='order_created' then 'order_received'
    when a.action='payment_observed' and a.detail->>'status'=a.detail->>'payment' then case a.detail->>'payment'
      when 'pending' then 'payment_pending' when 'in_process' then 'payment_pending' when 'approved' then 'payment_approved'
      when 'rejected' then 'payment_rejected' when 'cancelled' then 'order_cancelled'
      when 'refunded' then 'refund_verified' when 'partially_refunded' then 'partial_refund_verified' end
    when a.action in ('cancel','reservation_expired') then 'order_cancelled'
    when a.action='prepare' then 'preparing'
    when a.action='ready_dispatch' and o.delivery_method='pickup' then 'ready_pickup'
    when a.action='shipping_dispatch' then 'dispatched'
    when a.action='shipping_tracking_available' then 'tracking_available'
    when a.action in ('shipping_pickup','shipping_deliver') or (a.action='shipping_tracking_refresh' and a.detail->>'status'='delivered') then 'delivered'
    when a.action in ('shipping_exception','shipping_return') or (a.action='shipping_tracking_refresh' and a.detail->>'status' in ('exception','returned')) then 'delivery_exception'
  end;
  if kind is null then return; end if;
  if kind in ('dispatched','tracking_available','delivered','delivery_exception') then
    select tracking_number into guide from electroshop_private.shipments where order_id=o.id;
  end if;
  value:=jsonb_strip_nulls(jsonb_build_object('reference',o.reference,'total_cents',o.total_cents,'tracking',guide,'method',o.delivery_method));
  insert into electroshop_private.notification_outbox(order_id,event,channel,payload)
    select o.id,kind,channel,value from (values ('email'),('whatsapp')) c(channel)
    where channel='email' or exists (select 1 from electroshop_private.notification_consent where order_id=o.id and revoked_at is null)
    on conflict(order_id,event,channel,version) do nothing;
end $$;

create function electroshop_private.capture_notification()
returns trigger language plpgsql set search_path='' as $$
begin
  begin perform electroshop_private.project_notification(new);
  exception when others then
    insert into electroshop_private.notification_projection_retry(audit_id) values (new.id) on conflict do nothing;
  end;
  return new;
end $$;
create trigger commercial_notification after insert on electroshop_private.commercial_audit
for each row when (new.order_id is not null) execute function electroshop_private.capture_notification();

create function electroshop_private.capture_tracking_notification()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.tracking_number is not null and (tg_op='INSERT' or old.tracking_number is null) then
    insert into electroshop_private.commercial_audit(order_id,action) values(new.order_id,'shipping_tracking_available');
  end if;
  return new;
end $$;
create trigger shipping_tracking_notification after insert or update of tracking_number on electroshop_private.shipments
for each row execute function electroshop_private.capture_tracking_notification();

create function public.checkout_notification_attempt(p_token text,p_key uuid,p_request jsonb,p_config jsonb,p_total bigint,
  p_payment_provider text,p_environment text,p_quote jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare attempt jsonb; target uuid;
begin
  if p_request->>'method' is distinct from 'manual' or coalesce(p_request->>'phone','') !~ '^\+52[0-9]{10}$' then raise check_violation; end if;
  p_request:=p_request||'{"whatsapp_consent":"wa-order-v1"}'::jsonb;
  if p_quote is null then
    attempt:=public.checkout_pro_attempt('claim',p_token,p_key,p_request,p_config,p_total,p_payment_provider,p_environment,null,null);
  else
    attempt:=public.checkout_shipping_claim(p_token,p_key,p_request,p_config,p_total,p_payment_provider,p_environment,p_quote);
  end if;
  select id into strict target from electroshop_private.orders where reference=attempt#>>'{order,reference}';
  insert into electroshop_private.notification_consent(order_id,consent_version) values(target,'wa-order-v1') on conflict do nothing;
  if found then
    insert into electroshop_private.notification_outbox(order_id,event,channel,payload)
      select target,event,'whatsapp',payload from electroshop_private.notification_outbox where order_id=target and event='order_received' and channel='email'
      on conflict(order_id,event,channel,version) do nothing;
  end if;
  return attempt;
end $$;

create function electroshop_private.apply_notification_events(p_id uuid)
returns void language plpgsql set search_path='' as $$
declare n electroshop_private.notification_outbox; event electroshop_private.notification_provider_events;
begin
  select * into strict n from electroshop_private.notification_outbox where id=p_id for update;
  select * into event from electroshop_private.notification_provider_events where provider=n.provider and provider_id=n.provider_id
    order by case status when 'accepted' then 0 else 1 end desc,observed_at desc,
      case status when 'bounced' then 3 when 'failed' then 2 when 'delivered' then 1 else 0 end desc,event_id desc limit 1;
  if not found or (n.provider_observed_at is not null and event.observed_at<n.provider_observed_at) or event.status=n.status
    or (event.status='accepted' and n.status in ('delivered','bounced','failed')) then return; end if;
  update electroshop_private.notification_outbox set status=event.status,provider_observed_at=event.observed_at,
    failure=case when event.status in ('bounced','failed') then 'provider_'||event.status end,processed_at=clock_timestamp() where id=p_id;
  insert into electroshop_private.notification_attempts(notification_id,action,attempt,failure)
    values(p_id,'provider_event',n.attempt_count,case when event.status in ('bounced','failed') then 'provider_'||event.status end);
end $$;

create function public.notification_work(p_action text,p_id uuid,p_lease uuid,p_channel text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n electroshop_private.notification_outbox; a electroshop_private.commercial_audit; contact text; stamp timestamptz:=clock_timestamp();
  action text; result_failure text; result_provider text:=p_data->>'provider'; message_id text:=p_data->>'provider_id';
begin
  if p_action is null or p_action not in ('claim','complete') or p_channel is null or p_channel not in ('email','whatsapp')
    or p_lease is null or result_provider is null or not (result_provider='mock' or (p_channel='email' and result_provider='resend')
      or (p_channel='whatsapp' and result_provider='meta')) then raise check_violation; end if;
  if p_action='claim' then
    for a in select c.* from electroshop_private.notification_projection_retry r
      join electroshop_private.commercial_audit c on c.id=r.audit_id order by r.audit_id limit 8 for update of r skip locked loop
      begin
        perform electroshop_private.project_notification(a);
        delete from electroshop_private.notification_projection_retry where audit_id=a.id;
      exception when others then null;
      end;
    end loop;
    stamp:=clock_timestamp();
    with expired as (
      select id from electroshop_private.notification_outbox where status='processing' and lease_until<=stamp and channel=p_channel
      order by lease_until limit 20 for update skip locked
    ), recovered as (
      update electroshop_private.notification_outbox o set status='ambiguous',lease=null,lease_until=null,failure='lease_expired',processed_at=stamp
      from expired e where o.id=e.id returning o.id,o.attempt_count
    ) insert into electroshop_private.notification_attempts(notification_id,action,attempt,failure)
      select id,'ambiguous',attempt_count,'lease_expired' from recovered;
    select * into n from electroshop_private.notification_outbox where status='queued' and channel=p_channel and next_attempt_at<=stamp
      order by next_attempt_at,id limit 1 for update skip locked;
    if not found then return null; end if;
    select case when n.channel='email' then email else phone end into contact from electroshop_private.order_contacts where order_id=n.order_id;
    if contact is null or (n.channel='whatsapp' and not exists(select 1 from electroshop_private.notification_consent where order_id=n.order_id and revoked_at is null)) then
      update electroshop_private.notification_outbox set status='failed',failure='recipient_unavailable',processed_at=stamp where id=n.id;
      insert into electroshop_private.notification_attempts(notification_id,action,attempt,failure) values(n.id,'failed',n.attempt_count,'recipient_unavailable');
      return null;
    end if;
    update electroshop_private.notification_outbox set status='processing',lease=p_lease,lease_until=stamp+interval '2 minutes',
      provider=result_provider,attempt_count=attempt_count+1
      where id=n.id returning * into n;
    insert into electroshop_private.notification_attempts(notification_id,action,attempt) values(n.id,'claimed',n.attempt_count);
    return jsonb_build_object('id',n.id,'event',n.event,'version',n.version,'payload',n.payload,'recipient',contact);
  end if;
  if message_id is not null then perform pg_advisory_xact_lock(hashtextextended(result_provider||':'||message_id,1314)); end if;
  select * into strict n from electroshop_private.notification_outbox where id=p_id for update;
  if n.channel<>p_channel or n.provider<>result_provider then raise unique_violation; end if;
  if message_id is not null and n.provider_id=message_id then return jsonb_build_object('status',n.status); end if;
  if n.status<>'processing' or n.lease<>p_lease or n.lease_until<=stamp then raise unique_violation; end if;
  action:=p_data->>'status'; result_failure:=p_data->>'failure';
  if action is null or action not in ('accepted','queued','failed','ambiguous')
    or (action='accepted' and (message_id is null or result_failure is not null)) or (action<>'accepted' and message_id is not null)
    or (action<>'accepted' and (result_failure is null or result_failure not in ('rate_limited','rejected','response_uncertain','template_unavailable'))) then raise check_violation; end if;
  if action='queued' and n.attempt_count>=5 then action:='failed'; end if;
  update electroshop_private.notification_outbox set status=action,lease=null,lease_until=null,failure=result_failure,
    provider_id=message_id,processed_at=stamp,
    next_attempt_at=stamp+make_interval(secs=>least(3600,60*(2^n.attempt_count)::integer)) where id=n.id;
  insert into electroshop_private.notification_attempts(notification_id,action,attempt,failure) values(n.id,action,n.attempt_count,result_failure);
  if message_id is not null then perform electroshop_private.apply_notification_events(n.id); end if;
  return jsonb_build_object('status',action);
end $$;

create function public.notification_webhook(p_provider text,p_event text,p_message text,p_status text,p_observed timestamptz,p_notification uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  if coalesce(p_event,'') !~ '^[A-Za-z0-9._=+:/-]{1,240}$' or coalesce(p_message,'') !~ '^[A-Za-z0-9._=+:/-]{1,200}$'
    or p_observed is null or p_observed>clock_timestamp()+interval '5 minutes' then raise check_violation; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_provider||':'||p_message,1314));
  insert into electroshop_private.notification_provider_events(provider,event_id,provider_id,status,observed_at)
    values(p_provider,p_event,p_message,p_status,p_observed) on conflict do nothing;
  if not found then return false; end if;
  select id into target from electroshop_private.notification_outbox where provider=p_provider and provider_id=p_message;
  if target is null and p_notification is not null then
    update electroshop_private.notification_outbox set provider_id=p_message,lease=null,lease_until=null,status='accepted',
      failure=null,processed_at=clock_timestamp()
    where id=p_notification and provider=p_provider and provider_id is null and status in ('processing','ambiguous') returning id into target;
  end if;
  if target is not null then perform electroshop_private.apply_notification_events(target); end if;
  return true;
end $$;

create function public.notification_admin(p_actor uuid,p_action text,p_params jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n electroshop_private.notification_outbox; wanted_reference text:=p_params->>'reference'; wanted_status text:=p_params->>'status';
  channel_filter text:=p_params->>'channel'; offset_value integer:=coalesce((p_params->>'offset')::integer,0); result jsonb;
begin
  perform electroshop_private.assert_commercial_admin(p_actor);
  if offset_value not between 0 and 20000 or (wanted_reference is not null and wanted_reference !~ '^ES-[A-F0-9]{16}$') then raise check_violation; end if;
  if p_action='list' then
    select coalesce(jsonb_agg(to_jsonb(entry) order by entry.created_at desc,entry.id),'[]'::jsonb) into result from (
      select o.id,o.event,o.channel,o.version,o.status,o.attempt_count,o.failure,o.created_at,o.processed_at,t.reference,
        (o.status='failed' and o.provider_id is null and o.attempt_count<8 and o.failure in ('rate_limited','rejected','template_unavailable')) as can_retry
      from electroshop_private.notification_outbox o join electroshop_private.orders t on t.id=o.order_id
      where (wanted_reference is null or t.reference=wanted_reference) and (wanted_status is null or o.status=wanted_status)
        and (channel_filter is null or o.channel=channel_filter)
      order by o.created_at desc,o.id offset offset_value limit 21
    ) entry;
    return result;
  end if;
  select * into strict n from electroshop_private.notification_outbox where id=(p_params->>'id')::uuid for update;
  if p_action='history' then
    return coalesce((select jsonb_agg(to_jsonb(entry) order by entry.id desc) from (select id,action,attempt,actor,failure,occurred_at
      from electroshop_private.notification_attempts where notification_id=n.id order by id desc limit 50) entry),'[]'::jsonb);
  end if;
  if p_action='retry' then
    if n.status<>'failed' or n.provider_id is not null or n.attempt_count>=8 or n.failure not in ('rate_limited','rejected','template_unavailable')
      then raise check_violation; end if;
    update electroshop_private.notification_outbox set status='queued',next_attempt_at=clock_timestamp(),failure=null where id=n.id;
    insert into electroshop_private.notification_attempts(notification_id,action,attempt,actor) values(n.id,'manual_retry',n.attempt_count,p_actor);
    return '{"status":"queued"}'::jsonb;
  end if;
  raise check_violation;
end $$;

revoke all on function electroshop_private.project_notification(electroshop_private.commercial_audit),
  electroshop_private.capture_notification(),electroshop_private.capture_tracking_notification(),
  electroshop_private.apply_notification_events(uuid) from public,anon,authenticated,service_role;
revoke all on function public.notification_work(text,uuid,uuid,text,jsonb),public.notification_webhook(text,text,text,text,timestamptz,uuid),
  public.notification_admin(uuid,text,jsonb),public.checkout_notification_attempt(text,uuid,jsonb,jsonb,bigint,text,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.notification_work(text,uuid,uuid,text,jsonb),public.notification_webhook(text,text,text,text,timestamptz,uuid),
  public.notification_admin(uuid,text,jsonb),public.checkout_notification_attempt(text,uuid,jsonb,jsonb,bigint,text,text,jsonb) to service_role;

commit;
