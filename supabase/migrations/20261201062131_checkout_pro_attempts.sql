begin;

alter table electroshop_private.payment_attempts add column environment text not null
  check (environment in ('local','test','live'));

create function public.checkout_pro_attempt(p_action text,p_token text,p_key uuid,p_request jsonb,p_config jsonb,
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
revoke all on function public.checkout_pro_attempt(text,text,uuid,jsonb,jsonb,bigint,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.checkout_pro_attempt(text,text,uuid,jsonb,jsonb,bigint,text,text,text,text) to service_role;

create function public.checkout_pro_observe(p_environment text,p_provider text,p_event text,p_payment text,p_reference text,p_status text,
  p_cents bigint,p_refunded bigint,p_currency text,p_observed timestamptz)
returns text language plpgsql security definer set search_path='' as $$
begin
  perform 1 from electroshop_private.orders o join electroshop_private.payment_attempts a on a.order_id=o.id
    where o.reference=p_reference and a.provider=p_provider and a.environment=p_environment;
  if not found then raise no_data_found; end if;
  return public.commercial_payment_event(p_provider,p_event,p_payment,p_reference,p_status,p_cents,p_refunded,p_currency,p_observed);
end $$;
revoke all on function public.checkout_pro_observe(text,text,text,text,text,text,bigint,bigint,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.checkout_pro_observe(text,text,text,text,text,text,bigint,bigint,text,timestamptz) to service_role;

create function public.checkout_pro_event_recorded(p_provider text,p_event text,p_payment text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from electroshop_private.payment_events where provider=p_provider and event_id=p_event and provider_id=p_payment);
$$;
revoke all on function public.checkout_pro_event_recorded(text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.checkout_pro_event_recorded(text,text,text) to service_role;

create function public.commercial_availability(p_skus text[])
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(p.sku,least(i.physical-i.reserved,99)), '{}'::jsonb)
    from public.products p join public.categories c on c.id=p.category_id
    join electroshop_private.inventory i on i.product_id=p.id
    where cardinality(p_skus) between 1 and 100 and p.sku=any(p_skus) and p.catalog_status='verified'
      and p.is_active and c.is_active and p.price_cents>0;
$$;
revoke all on function public.commercial_availability(text[]) from public,anon,authenticated,service_role;
grant execute on function public.commercial_availability(text[]) to service_role;

alter table electroshop_private.orders drop constraint orders_payment_state_check,
  add constraint orders_payment_state_check check (payment_state in
    ('pending','in_process','approved','rejected','cancelled','refunded','partially_refunded','disputed','charged_back','unknown'));
alter table electroshop_private.payments drop constraint payments_status_check,
  add constraint payments_status_check check (status in
    ('pending','in_process','approved','rejected','cancelled','refunded','partially_refunded','disputed','charged_back','unknown'));

create or replace function public.commercial_payment_event(p_provider text,p_event text,p_payment text,p_reference text,p_status text,
  p_cents bigint,p_refunded bigint,p_currency text,p_observed timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare target electroshop_private.orders%rowtype; prior electroshop_private.payments%rowtype;
  saved_event text; payment_key text; paid_state text; ship_state text; issue text; winner text;
begin
  if p_provider is null or p_provider not in ('mercadopago','mock') or coalesce(length(p_event),0) not between 1 and 150
    or p_payment is null or p_payment !~ '^[A-Za-z0-9_-]{1,100}$'
    or p_status is null or p_status not in ('pending','in_process','approved','rejected','cancelled','refunded','partially_refunded','disputed','charged_back','unknown')
    or p_currency is distinct from 'MXN' or p_cents is null or p_cents<=0
    or p_refunded is null or p_refunded not between 0 and p_cents or p_observed is null
    or (p_status='refunded' and p_refunded<>p_cents)
    or (p_status='partially_refunded' and p_refunded not between 1 and p_cents-1)
    or (p_status in ('pending','in_process','approved','rejected','cancelled') and p_refunded<>0)
  then raise check_violation; end if;

  select * into strict target from electroshop_private.orders where reference=p_reference for update;
  if p_cents<>target.total_cents then raise check_violation; end if;
  -- Serialize observations for the same provider payment even if a bad reference points at another order.
  perform pg_advisory_xact_lock(hashtextextended(p_provider||':'||p_payment,1390));
  select * into prior from electroshop_private.payments where provider=p_provider and provider_id=p_payment;
  if found and prior.order_id<>target.id then raise check_violation; end if;
  insert into electroshop_private.payment_events(provider,event_id,provider_id) values(p_provider,p_event,p_payment)
    on conflict do nothing returning provider_id into saved_event;
  if not found then
    select provider_id into strict saved_event from electroshop_private.payment_events where provider=p_provider and event_id=p_event;
    if saved_event<>p_payment then raise unique_violation; end if;
    return 'duplicate';
  end if;
  if prior.provider_id is not null and (
    p_observed<prior.observed_at or p_refunded<prior.refunded_cents
    or (prior.status in ('approved','partially_refunded','refunded','disputed','charged_back') and p_status in ('pending','in_process','rejected','cancelled','unknown'))
    or (prior.status='in_process' and p_status='pending')
    or (prior.status in ('rejected','cancelled') and p_status in ('pending','in_process'))
    or (prior.status in ('refunded','charged_back') and prior.status<>p_status)
    or (prior.status='partially_refunded' and p_status='approved')
  ) then return 'stale'; end if;

  insert into electroshop_private.payments(provider,provider_id,order_id,status,amount_cents,refunded_cents,currency,observed_at)
    values(p_provider,p_payment,target.id,p_status,p_cents,p_refunded,p_currency,p_observed)
    on conflict (provider,provider_id) do update set status=excluded.status,refunded_cents=excluded.refunded_cents,observed_at=excluded.observed_at;

  payment_key:=p_provider||':'||p_payment;
  paid_state:=target.payment_state; ship_state:=target.fulfillment_state; issue:=target.exception_code; winner:=target.payment_winner;
  if p_status='approved' then
    if winner is null then
      winner:=payment_key; paid_state:='approved';
      if ship_state='awaiting_payment' and target.expires_at>clock_timestamp()
        and (select count(*) from electroshop_private.reservations where order_id=target.id and status='held')=
            (select count(*) from electroshop_private.order_items where order_id=target.id)
      then
        perform electroshop_private.resolve_reservations(target.id,true,'payment_approved');
        ship_state:='ready'; issue:=null;
      else
        perform electroshop_private.resolve_reservations(target.id,false,'late_payment');
        ship_state:='manual_review'; issue:='approved_without_reservation';
      end if;
    elsif winner=payment_key and paid_state='disputed' then
      paid_state:='approved'; issue:='dispute_resolved_requires_review';
    elsif winner<>payment_key then
      issue:='multiple_approved_payments';
      if ship_state not in ('shipped','delivered') then ship_state:='manual_review'; end if;
    end if;
  elsif p_status in ('refunded','partially_refunded','disputed','charged_back') then
    if winner is null or winner=payment_key then
      winner:=payment_key; paid_state:=p_status;
      perform electroshop_private.resolve_reservations(target.id,false,'payment_exception');
      if ship_state not in ('shipped','delivered') then ship_state:='manual_review'; end if;
      issue:='payment_'||p_status;
    end if;
  elsif winner is null and ship_state='awaiting_payment' then
    paid_state:=p_status;
    if p_status in ('rejected','cancelled') then
      perform electroshop_private.resolve_reservations(target.id,false,'payment_'||p_status);
      ship_state:='cancelled'; issue:='payment_'||p_status;
    end if;
  end if;

  update electroshop_private.orders set payment_state=paid_state,fulfillment_state=ship_state,
    payment_winner=winner,exception_code=issue,updated_at=clock_timestamp() where id=target.id;
  insert into electroshop_private.commercial_audit(order_id,action,detail)
    values(target.id,'payment_observed',jsonb_build_object('provider',p_provider,'status',p_status,
      'payment',paid_state,'fulfillment',ship_state,'exception',issue));
  return 'recorded';
end $$;

create or replace function electroshop_private.guest_snapshot(p_order electroshop_private.orders)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('reference',p_order.reference,'payment',p_order.payment_state,'fulfillment',p_order.fulfillment_state,
    'currency','MXN','subtotal_cents',p_order.subtotal_cents,'delivery_cents',p_order.delivery_cents,'total_cents',p_order.total_cents,
    'created_at',p_order.created_at,'delivery_method',p_order.delivery_method,
    'resume_allowed',p_order.fulfillment_state='awaiting_payment' and p_order.payment_state='pending'
      and not exists (select 1 from electroshop_private.payments where order_id=p_order.id and status='pending'),'expires_at',p_order.expires_at,
    'items', (select jsonb_agg(jsonb_build_object('sku',sku,'name',name,'quantity',quantity,'unit_cents',unit_cents) order by sku)
      from electroshop_private.order_items where order_id=p_order.id))
$$;

commit;
