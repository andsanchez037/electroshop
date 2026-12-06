begin;

drop index electroshop_private.order_contacts_email;
drop index electroshop_private.order_contacts_phone;
-- The customer lookup normalizes the optional international prefix on both sides.
drop index electroshop_private.order_contact_phone;
create index order_contact_phone_normalized on electroshop_private.order_contacts ((ltrim(phone,'+'))) where phone is not null;

alter table electroshop_private.payments add column merchant_order_id text check (merchant_order_id ~ '^[0-9]{1,20}$');

create table electroshop_private.payment_exceptions (
  order_id uuid not null references electroshop_private.orders(id) on delete restrict,
  provider text not null check (provider in ('mercadopago','mock')),
  provider_id text not null check (provider_id ~ '^[0-9]{1,20}$'),
  code text not null check (code in ('amount_mismatch','currency_mismatch','reference_mismatch','association_conflict','association_unverified','payment_data_invalid')),
  observed_at timestamptz not null,
  resolved_at timestamptz,
  primary key (order_id,provider,provider_id,code)
);
alter table electroshop_private.payment_exceptions enable row level security;
revoke all on electroshop_private.payment_exceptions from public,anon,authenticated,service_role;
create index payment_exceptions_open on electroshop_private.payment_exceptions(observed_at desc,order_id) where resolved_at is null;

-- Preserve the local SQL fixtures and prevent the historical service RPC from applying live observations.
alter function public.commercial_payment_event(text,text,text,text,text,bigint,bigint,text,timestamptz) set schema electroshop_private;
revoke all on function electroshop_private.commercial_payment_event(text,text,text,text,text,bigint,bigint,text,timestamptz)
  from public,anon,authenticated,service_role;

create function public.commercial_payment_event(p_provider text,p_event text,p_payment text,p_reference text,p_status text,
  p_cents bigint,p_refunded bigint,p_currency text,p_observed timestamptz)
returns text language plpgsql security definer set search_path='' as $$
begin
  if p_provider is distinct from 'mock' or exists (
    select 1 from electroshop_private.orders o join electroshop_private.payment_attempts a on a.order_id=o.id
    where o.reference=p_reference and a.provider<>'mock'
  ) then raise insufficient_privilege; end if;
  return electroshop_private.commercial_payment_event(p_provider,p_event,p_payment,p_reference,p_status,p_cents,p_refunded,p_currency,p_observed);
end $$;
revoke all on function public.commercial_payment_event(text,text,text,text,text,bigint,bigint,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.commercial_payment_event(text,text,text,text,text,bigint,bigint,text,timestamptz) to service_role;

create function public.checkout_pro_verified_observation(p_environment text,p_provider text,p_event text,p_payment text,
  p_reference text,p_merchant_reference text,p_preference text,p_merchant_order text,p_status text,p_cents bigint,p_refunded bigint,p_currency text,
  p_observed timestamptz,p_expected_reference text)
returns text language plpgsql security definer set search_path='' as $$
declare anchor uuid; preference_order uuid; target electroshop_private.orders%rowtype;
  previous electroshop_private.payments%rowtype; issue text; event_payment text; outcome text;
begin
  if not coalesce((p_provider='mock' and p_environment='local') or (p_provider='mercadopago' and p_environment in ('test','live')),false)
    or coalesce(p_payment,'') !~ '^[0-9]{1,20}$' or coalesce(length(p_event),0) not between 1 and 150 or p_observed is null
  then raise check_violation; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_provider||':'||p_payment,1390));
  select provider_id into event_payment from electroshop_private.payment_events where provider=p_provider and event_id=p_event;
  if found then
    if event_payment<>p_payment then raise unique_violation; end if;
    return 'duplicate';
  end if;

  select a.order_id into preference_order from electroshop_private.payment_attempts a
    where a.preference_id=p_preference and a.provider=p_provider and a.environment=p_environment and a.state='ready';
  select p.* into previous from electroshop_private.payments p join electroshop_private.payment_attempts a
    on a.order_id=p.order_id and a.provider=p.provider and a.environment=p_environment
    where p.provider=p_provider and p.provider_id=p_payment;
  anchor:=coalesce(previous.order_id,preference_order);
  if anchor is null then return 'unassociated'; end if;
  select * into strict target from electroshop_private.orders where id=anchor for update;
  if p_expected_reference is not null and p_expected_reference<>target.reference then return 'unassociated'; end if;

  issue:=case
    when preference_order is null then case when p_preference is null then 'association_unverified' else 'association_conflict' end
    when anchor<>preference_order or (previous.merchant_order_id is not null and previous.merchant_order_id is distinct from p_merchant_order) then 'association_conflict'
    when coalesce(p_merchant_order,'') !~ '^[0-9]{1,20}$' then 'association_unverified'
    when p_reference is distinct from target.reference or p_merchant_reference is distinct from target.reference then 'reference_mismatch'
    when p_currency is distinct from target.currency then 'currency_mismatch'
    when p_cents is distinct from target.total_cents then 'amount_mismatch'
    when p_status is null or p_status not in ('pending','in_process','approved','rejected','cancelled','refunded','partially_refunded','disputed','charged_back','unknown')
      or p_refunded is null or p_refunded not between 0 and p_cents
      or (p_status='refunded' and p_refunded<>p_cents)
      or (p_status='partially_refunded' and p_refunded not between 1 and p_cents-1)
      or (p_status in ('pending','in_process','approved','rejected','cancelled') and p_refunded<>0)
      then 'payment_data_invalid'
  end;

  if issue is null then
    outcome:=electroshop_private.commercial_payment_event(p_provider,p_event,p_payment,target.reference,p_status,p_cents,p_refunded,p_currency,p_observed);
    if outcome='recorded' then
      update electroshop_private.payments set merchant_order_id=p_merchant_order
        where provider=p_provider and provider_id=p_payment and merchant_order_id is null;
      update electroshop_private.payment_exceptions set resolved_at=clock_timestamp()
        where order_id=anchor and provider=p_provider and provider_id=p_payment and resolved_at is null and observed_at<=p_observed;
    end if;
    return outcome;
  end if;

  insert into electroshop_private.payment_events(provider,event_id,provider_id) values(p_provider,p_event,p_payment)
    on conflict do nothing returning provider_id into event_payment;
  if not found then
    select provider_id into strict event_payment from electroshop_private.payment_events where provider=p_provider and event_id=p_event;
    if event_payment<>p_payment then raise unique_violation; end if;
    return 'duplicate';
  end if;

  insert into electroshop_private.payment_exceptions(order_id,provider,provider_id,code,observed_at,resolved_at)
    values(anchor,p_provider,p_payment,issue,p_observed,case when previous.observed_at>p_observed then clock_timestamp() end)
    on conflict(order_id,provider,provider_id,code) do update set
      observed_at=excluded.observed_at,resolved_at=excluded.resolved_at
      where payment_exceptions.observed_at<=excluded.observed_at;
  return 'exception';
end $$;
revoke all on function public.checkout_pro_verified_observation(text,text,text,text,text,text,text,text,text,bigint,bigint,text,timestamptz,text)
  from public,anon,authenticated,service_role;
grant execute on function public.checkout_pro_verified_observation(text,text,text,text,text,text,text,text,text,bigint,bigint,text,timestamptz,text) to service_role;


create function public.commercial_payment_exceptions(p_actor uuid,p_reference text,p_offset integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  perform electroshop_private.assert_commercial_admin(p_actor);
  if p_offset is null or p_offset not between 0 and 20000
    or (p_reference is not null and p_reference !~ '^ES-[A-F0-9]{16}$') then raise check_violation; end if;
  select coalesce(jsonb_agg(to_jsonb(page) order by (page.resolved_at is not null),page.observed_at desc,page.reference,page.provider,page.provider_id,page.code),'[]'::jsonb)
    into result from (
      select o.reference,e.provider,e.provider_id,e.code,e.observed_at,e.resolved_at
      from electroshop_private.payment_exceptions e join electroshop_private.orders o on o.id=e.order_id
      where (p_reference is null and e.resolved_at is null) or o.reference=p_reference
      order by (e.resolved_at is not null),e.observed_at desc,o.reference,e.provider,e.provider_id,e.code
      offset p_offset limit 21
    ) page;
  return result;
end $$;
revoke all on function public.commercial_payment_exceptions(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.commercial_payment_exceptions(uuid,text,integer) to service_role;

create function electroshop_private.block_fulfillment_with_payment_exception()
returns trigger language plpgsql set search_path='' as $$
begin
  if exists(select 1 from electroshop_private.payment_exceptions where order_id=new.id and resolved_at is null)
  then raise exception 'Payment exception open' using errcode='P0102'; end if;
  return new;
end $$;
revoke all on function electroshop_private.block_fulfillment_with_payment_exception() from public,anon,authenticated,service_role;
create trigger orders_payment_exception_hold before update of fulfillment_state on electroshop_private.orders
for each row when (old.fulfillment_state is distinct from new.fulfillment_state and new.fulfillment_state in ('preparing','ready_for_dispatch'))
execute function electroshop_private.block_fulfillment_with_payment_exception();

create or replace function public.commercial_admin_reconcile(p_actor uuid,p_operation uuid,p_result jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare request electroshop_private.commercial_audit%rowtype; target electroshop_private.orders%rowtype; outcome text;
begin
  perform electroshop_private.assert_commercial_admin(p_actor);
  if p_operation is null then raise check_violation; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_operation::text,8213));
  select * into strict request from electroshop_private.commercial_audit where operation_id=p_operation and action='reconcile_claim';
  if request.actor is distinct from p_actor then raise insufficient_privilege; end if;
  select * into strict target from electroshop_private.orders where id=request.order_id;
  if exists(select 1 from electroshop_private.commercial_audit
    where order_id=target.id and action='reconciled' and detail->>'operation'=p_operation::text)
  then return 'duplicate'; end if;
  if p_result is null then
    if not exists(select 1 from electroshop_private.commercial_audit
      where order_id=target.id and action='reconciliation_failed' and detail->>'operation'=p_operation::text)
    then
      insert into electroshop_private.commercial_audit(order_id,actor,action,detail)
        values(target.id,p_actor,'reconciliation_failed',jsonb_build_object('operation',p_operation));
    end if;
    return 'failed';
  end if;
  if p_result->>'payment' is distinct from request.detail#>>'{request,payment}' then raise check_violation; end if;
  outcome:=public.checkout_pro_verified_observation(p_result->>'environment',p_result->>'provider','admin:'||p_operation::text,
    p_result->>'payment',p_result->>'reference',p_result->>'merchant_reference',p_result->>'preference',p_result->>'merchant_order',p_result->>'status',
    (p_result->>'cents')::bigint,(p_result->>'refund')::bigint,p_result->>'currency',(p_result->>'observed')::timestamptz,target.reference);
  if outcome='unassociated' then raise no_data_found; end if;
  insert into electroshop_private.commercial_audit(order_id,actor,action,detail)
    values(target.id,p_actor,'reconciled',jsonb_build_object('operation',p_operation,'outcome',outcome,'status',case when outcome='recorded' then p_result->>'status' end));
  return outcome;
end $$;

create or replace function public.checkout_pro_attempt(p_action text,p_token text,p_key uuid,p_request jsonb,p_config jsonb,
  p_total bigint,p_provider text,p_environment text,p_preference text,p_url text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target electroshop_private.orders%rowtype; attempt electroshop_private.payment_attempts%rowtype;
  snapshot jsonb; should_create boolean:=false;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise insufficient_privilege; end if;
  if p_action is null or p_action not in ('claim','ready','review') or p_provider is null or p_environment is null
    or not ((p_provider='mock' and p_environment='local') or (p_provider='mercadopago' and p_environment in ('test','live')))
  then raise check_violation; end if;
  if p_action='claim' and p_request is not null then
    snapshot:=public.commercial_guest('create',p_token,p_key,p_request,p_config);
    -- The browser's confirmed amount is a precondition. PostgreSQL independently calculates the charge.
    if (snapshot->>'total_cents')::bigint is distinct from p_total then
      raise exception 'Quote changed' using errcode='P0101';
    end if;
  end if;

  select * into strict target from electroshop_private.orders
    where tracking_hash=sha256(convert_to(p_token,'UTF8')) for update;
  select * into attempt from electroshop_private.payment_attempts where order_id=target.id and provider=p_provider;
  if found and attempt.environment<>p_environment then raise insufficient_privilege; end if;
  if p_action in ('claim','ready') and exists (
    select 1 from electroshop_private.payment_exceptions where order_id=target.id and resolved_at is null
  ) then raise exception 'Payment exception open' using errcode='P0102'; end if;
  if p_action in ('claim','ready') and
    (target.fulfillment_state<>'awaiting_payment' or target.payment_state<>'pending' or exists (select 1 from electroshop_private.payments where order_id=target.id and status='pending') or target.expires_at<=clock_timestamp()
      or not exists (select 1 from electroshop_private.reservations where order_id=target.id and status='held')
      or exists (select 1 from electroshop_private.reservations where order_id=target.id and status<>'held'))
  then raise exception 'Payment unavailable' using errcode='P0003'; end if;

  if p_action='claim' and attempt.id is null then
    insert into electroshop_private.payment_attempts(order_id,provider,environment,state) values(target.id,p_provider,p_environment,'creating')
      returning * into attempt;
    should_create:=true;
  elsif p_action='ready' then
    if attempt.id is null or coalesce(p_preference,'') !~ '^[A-Za-z0-9_-]{1,150}$'
      or coalesce(length(p_url),0) not between 10 and 2048 then raise check_violation; end if;
    if attempt.state='ready' and (attempt.preference_id<>p_preference or attempt.checkout_url<>p_url) then raise unique_violation; end if;
    update electroshop_private.payment_attempts set state='ready',preference_id=p_preference,checkout_url=p_url,updated_at=clock_timestamp()
      where id=attempt.id returning * into attempt;
  elsif p_action='review' and attempt.state='creating' then
    update electroshop_private.payment_attempts set state='review',updated_at=clock_timestamp() where id=attempt.id returning * into attempt;
    insert into electroshop_private.commercial_audit(order_id,action,detail) values(target.id,'preference_recovery_required',
      jsonb_build_object('provider',p_provider));
  end if;

  return jsonb_build_object('state',attempt.state,'create',should_create,'checkout_url',attempt.checkout_url,'preference_id',attempt.preference_id,
    'order',electroshop_private.guest_snapshot(target));
end $$;

create or replace function electroshop_private.guest_snapshot(p_order electroshop_private.orders)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('reference',p_order.reference,'payment',p_order.payment_state,'fulfillment',p_order.fulfillment_state,
    'currency','MXN','subtotal_cents',p_order.subtotal_cents,'delivery_cents',p_order.delivery_cents,'total_cents',p_order.total_cents,
    'created_at',p_order.created_at,'delivery_method',p_order.delivery_method,
    'resume_allowed',p_order.fulfillment_state='awaiting_payment' and p_order.payment_state='pending'
      and not exists (select 1 from electroshop_private.payment_exceptions where order_id=p_order.id and resolved_at is null)
      and not exists (select 1 from electroshop_private.payments where order_id=p_order.id and status='pending'),'expires_at',p_order.expires_at,
    'items', (select jsonb_agg(jsonb_build_object('sku',sku,'name',name,'quantity',quantity,'unit_cents',unit_cents) order by sku)
      from electroshop_private.order_items where order_id=p_order.id))
$$;


commit;
