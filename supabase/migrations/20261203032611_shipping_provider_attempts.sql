begin;

create table electroshop_private.shipping_orders (
  order_id uuid primary key references electroshop_private.orders(id),
  provider text not null check (provider in ('mock','skydropx')),
  environment text not null check ((provider='mock' and environment='local') or (provider='skydropx' and environment in ('test','live'))),
  rate_id uuid not null,
  carrier text not null check (carrier ~ '^[a-zA-Z0-9_-]{1,60}$'),
  carrier_name text not null check (char_length(carrier_name) between 1 and 80),
  service text not null check (char_length(service) between 1 and 100),
  cost_cents integer not null check (cost_cents between 0 and 99999999),
  checkout_service jsonb,
  estimated_days integer check (estimated_days between 1 and 365),
  profile jsonb not null check (jsonb_typeof(profile)='object' and octet_length(profile::text)<500),
  rate_expires_at timestamptz not null,
  unique (provider,environment,rate_id)
);
create unique index shipping_checkout_rate on electroshop_private.shipping_orders ((checkout_service->>'rate_id')) where checkout_service is not null;
create table electroshop_private.shipping_attempts (
  order_id uuid primary key references electroshop_private.shipping_orders(order_id),
  operation uuid not null unique,
  actor uuid not null,
  status text not null check (status in ('requested','review','recorded','financial_hold')),
  shipment_id uuid unique,
  evidence_tracking text check (evidence_tracking ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$'),
  evidence_has_label boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
alter table electroshop_private.shipments
  add column provider_observed_at timestamptz,
  add column label_available boolean not null default false;

alter table electroshop_private.shipping_orders enable row level security;
alter table electroshop_private.shipping_attempts enable row level security;
revoke all on electroshop_private.shipping_orders,electroshop_private.shipping_attempts from public,anon,authenticated,service_role;

create function public.checkout_shipping_claim(p_token text,p_key uuid,p_request jsonb,p_config jsonb,p_total bigint,
  p_payment_provider text,p_environment text,p_quote jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare attempt jsonb; target electroshop_private.orders; existing electroshop_private.shipping_orders;
  quote_id uuid:=(p_quote->>'id')::uuid; quote_price integer:=(p_quote->>'cents')::integer;
  service_provider text:=p_quote->>'provider';
begin
  if p_quote->>'environment' is distinct from p_environment or p_request->>'method' is distinct from 'manual'
    or p_request->>'shipping_rate' is distinct from quote_id::text or quote_price is null then raise check_violation; end if;
  attempt:=public.checkout_pro_attempt('claim',p_token,p_key,p_request,p_config||jsonb_build_object('delivery_cents',quote_price),
    p_total,p_payment_provider,p_environment,null,null);
  select * into strict target from electroshop_private.orders where reference=attempt#>>'{order,reference}';
  select * into existing from electroshop_private.shipping_orders where order_id=target.id;
  if found then
    if existing.rate_id<>quote_id or existing.cost_cents<>quote_price or existing.provider<>service_provider then raise unique_violation; end if;
  else
    if to_timestamp((p_quote->>'expires')::bigint)<=clock_timestamp() or target.delivery_cents<>quote_price then
      raise exception 'Quote expired' using errcode='P0101'; end if;
    insert into electroshop_private.shipping_orders(order_id,provider,environment,rate_id,carrier,carrier_name,service,cost_cents,estimated_days,profile,rate_expires_at)
      values(target.id,service_provider,p_environment,quote_id,p_quote->>'carrier',p_quote->>'name',p_quote->>'service',quote_price,
        (p_quote->>'days')::integer,p_quote->'profile',to_timestamp((p_quote->>'provider_expires')::bigint));
    update electroshop_private.shipping_orders set checkout_service=jsonb_build_object('carrier',p_quote->>'name','service',p_quote->>'service',
      'estimated_days',(p_quote->>'days')::integer,'cost_cents',quote_price,'rate_id',quote_id) where order_id=target.id;
  end if;
  return attempt;
end $$;
revoke all on function public.checkout_shipping_claim(text,uuid,jsonb,jsonb,bigint,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.checkout_shipping_claim(text,uuid,jsonb,jsonb,bigint,text,text,jsonb) to service_role;

-- Existing manual actions handle dispatch and physical delivery for either carrier workflow.
create function electroshop_private.shipping_manual_guard()
returns trigger language plpgsql set search_path='' as $$
begin
  if exists (select 1 from electroshop_private.shipping_orders where order_id=new.order_id) then
    if not exists (select 1 from electroshop_private.shipping_attempts where order_id=new.order_id and status='recorded')
      or (new.status='dispatched' and (new.tracking_number is null or not new.label_available)) then
      raise exception 'Provider shipment unresolved' using errcode='P0003';
    end if;
  end if;
  return new;
end $$;
revoke all on function electroshop_private.shipping_manual_guard() from public,anon,authenticated,service_role;
create trigger shipping_guard before insert or update of status on electroshop_private.shipments
for each row execute function electroshop_private.shipping_manual_guard();

create function public.commercial_shipping_provider(p_actor uuid,p_reference text,p_action text,p_operation uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target electroshop_private.orders; selected electroshop_private.shipping_orders;
  attempt electroshop_private.shipping_attempts; shipment electroshop_private.shipments; result jsonb;
  evidence_id uuid; tracking text; next_status text; observed timestamptz; outcome text;
begin
  perform electroshop_private.assert_commercial_admin(p_actor);
  if coalesce(p_reference,'') !~ '^ES-[A-F0-9]{16}$' or p_action is null or p_action not in
    ('details','quote_context','select_rate','claim','complete','failed','lookup','label','refresh') or octet_length(p_data::text)>2048 then raise check_violation; end if;
  select * into strict target from electroshop_private.orders where reference=p_reference for update;
  select * into selected from electroshop_private.shipping_orders where order_id=target.id;
  if p_action in ('quote_context','select_rate') then
    perform electroshop_private.assert_fulfillment_eligible(target);
    if target.fulfillment_state not in ('preparing','ready_for_dispatch') or target.delivery_method<>'manual'
      or exists (select 1 from electroshop_private.shipping_attempts where order_id=target.id)
      or exists (select 1 from electroshop_private.shipments where order_id=target.id) then raise check_violation; end if;
    if p_action='quote_context' then
      return jsonb_build_object('address',(select jsonb_build_object('postal_code',postal_code,'state',state,
        'municipality',municipality,'neighborhood',neighborhood) from electroshop_private.order_addresses where order_id=target.id and kind='shipping'),
        'profile',selected.profile);
    end if;
    if p_data->>'provider' not in ('mock','skydropx') or (p_data->>'expires')::bigint<=extract(epoch from clock_timestamp())
      or p_operation is null then raise check_violation; end if;
    insert into electroshop_private.shipping_orders(order_id,provider,environment,rate_id,carrier,carrier_name,service,cost_cents,estimated_days,profile,rate_expires_at)
      values(target.id,p_data->>'provider',p_data->>'environment',(p_data->>'id')::uuid,p_data->>'carrier',p_data->>'name',p_data->>'service',
        (p_data->>'cents')::integer,(p_data->>'days')::integer,p_data->'profile',to_timestamp((p_data->>'provider_expires')::bigint))
      on conflict (order_id) do update set provider=excluded.provider,environment=excluded.environment,rate_id=excluded.rate_id,carrier=excluded.carrier,
        carrier_name=excluded.carrier_name,service=excluded.service,cost_cents=excluded.cost_cents,estimated_days=excluded.estimated_days,
        profile=excluded.profile,rate_expires_at=excluded.rate_expires_at;
    insert into electroshop_private.commercial_audit(order_id,actor,action,detail)
      values(target.id,p_actor,'shipping_select_rate',jsonb_build_object('provider',p_data->>'provider','rate_id',p_data->>'id','cost_cents',p_data->'cents'));
    return '{"status":"selected"}'::jsonb;
  end if;
  if selected.order_id is null then
    if p_action='details' then return null; end if;
    raise no_data_found;
  end if;
  select * into attempt from electroshop_private.shipping_attempts where order_id=target.id;
  select * into shipment from electroshop_private.shipments where order_id=target.id;
  result:=jsonb_build_object('provider',selected.provider,'environment',selected.environment,'service',selected.service,
    'carrier',selected.carrier_name,'status',attempt.status,'label_available',coalesce(shipment.label_available,false),
    'provider_id',attempt.shipment_id,'claimed_at',attempt.created_at);
  if p_action='details' then return result; end if;

  if p_action in ('claim','label') then
    perform electroshop_private.assert_fulfillment_eligible(target);
    if target.fulfillment_state not in ('ready_for_dispatch','shipped','delivered') then raise check_violation; end if;
  end if;
  if p_action='claim' then
    if target.fulfillment_state<>'ready_for_dispatch' or p_operation is null then raise check_violation; end if;
    if attempt.order_id is not null then return result||'{"send":false}'::jsonb; end if;
    if selected.rate_expires_at<=clock_timestamp() or shipment.order_id is not null then raise check_violation; end if;
    insert into electroshop_private.shipping_attempts(order_id,operation,actor,status)
      values(target.id,p_operation,p_actor,'requested');
    return result||jsonb_build_object('send',true,'rate',jsonb_build_object('id',selected.rate_id,'carrier',selected.carrier,
      'name',selected.carrier_name,'service',selected.service,'cents',selected.cost_cents,'days',selected.estimated_days),'profile',selected.profile,
      'contact',(select jsonb_build_object('name',c.customer_name,'phone',c.phone,'email',c.email)
        from electroshop_private.order_contacts c where c.order_id=target.id),
      'address',(select to_jsonb(a)-'order_id'-'kind' from electroshop_private.order_addresses a where a.order_id=target.id and a.kind='shipping'));
  end if;
  if attempt.order_id is null then raise no_data_found; end if;
  if p_action='lookup' then return result||jsonb_build_object('rate_id',selected.rate_id); end if;
  if p_action='label' then
    if attempt.status<>'recorded' or not coalesce(shipment.label_available,false) then raise check_violation; end if;
    return result||jsonb_build_object('tracking',shipment.tracking_number);
  end if;
  if p_action='failed' then
    if attempt.operation is distinct from p_operation then raise insufficient_privilege; end if;
    update electroshop_private.shipping_attempts set status='review',updated_at=clock_timestamp()
      where order_id=target.id and status='requested';
    return '{"status":"review"}'::jsonb;
  end if;
  evidence_id:=(p_data->>'id')::uuid;
  tracking:=p_data->>'tracking';
  if evidence_id is null or (attempt.shipment_id is not null and attempt.shipment_id<>evidence_id)
    or (coalesce(shipment.tracking_number,attempt.evidence_tracking) is not null and tracking is not null
      and tracking<>coalesce(shipment.tracking_number,attempt.evidence_tracking)) then raise unique_violation; end if;
  if p_action='complete' then
    if attempt.operation is distinct from p_operation and ((p_data->>'rate')::uuid is distinct from selected.rate_id
      or (attempt.status='requested' and attempt.created_at>clock_timestamp()-interval '1 minute')) then raise insufficient_privilege; end if;
    if attempt.status='recorded' then return result; end if;
    outcome:='recorded';
    begin
      perform electroshop_private.assert_fulfillment_eligible(target);
      if target.fulfillment_state<>'ready_for_dispatch' then raise check_violation; end if;
    exception when sqlstate 'P0102' or sqlstate 'P0003' or check_violation then outcome:='financial_hold';
    end;
    tracking:=coalesce(tracking,attempt.evidence_tracking);
    update electroshop_private.shipping_attempts set status=outcome,shipment_id=evidence_id,evidence_tracking=tracking,
      evidence_has_label=evidence_has_label or coalesce((p_data->>'label_available')::boolean,false),updated_at=clock_timestamp()
      where order_id=target.id returning * into attempt;
    if outcome='recorded' then
      insert into electroshop_private.shipments(order_id,method,status,carrier,tracking_number,weight_g,length_cm,width_cm,height_cm,label_available)
      values(target.id,'manual','ready',case when tracking is not null then selected.carrier_name end,tracking,
        ((selected.profile->>'weight')::numeric*1000)::integer,(selected.profile->>'length')::integer,
        (selected.profile->>'width')::integer,(selected.profile->>'height')::integer,attempt.evidence_has_label);
    end if;
    insert into electroshop_private.commercial_audit(order_id,actor,action,detail)
      values(target.id,p_actor,'shipping_provider_create',jsonb_build_object('outcome',outcome,'provider_id',evidence_id));
    return jsonb_build_object('status',outcome);
  end if;
  if attempt.status<>'recorded' or attempt.shipment_id is null then raise check_violation; end if;
  observed:=(p_data->>'observed')::timestamptz;
  next_status:=case
    when observed is null or observed>clock_timestamp()+interval '5 minutes' or observed<=shipment.provider_observed_at then null
    when p_data->>'status'='in_transit' and shipment.status in ('dispatched','exception') then 'in_transit'
    when p_data->>'status'='out_for_delivery' and shipment.status in ('dispatched','in_transit','exception') then 'out_for_delivery'
    when p_data->>'status'='delivered' and shipment.status in ('dispatched','in_transit','out_for_delivery','exception') then 'delivered'
    when p_data->>'status'='exception' and shipment.status in ('dispatched','in_transit','out_for_delivery') then 'exception'
    when p_data->>'status'='returned' and shipment.status in ('dispatched','in_transit','out_for_delivery','exception') then 'returned'
  end;
  update electroshop_private.shipments set carrier=case when tracking is not null then selected.carrier_name else carrier end,
    tracking_number=coalesce(tracking,tracking_number),label_available=label_available or coalesce((p_data->>'label_available')::boolean,false),
    status=coalesce(next_status,status), provider_observed_at=case when next_status is not null then observed else provider_observed_at end,
    delivered_at=case when next_status='delivered' then observed else delivered_at end,updated_at=clock_timestamp() where order_id=target.id;
  if next_status='delivered' then
    update electroshop_private.orders set fulfillment_state='delivered',updated_at=clock_timestamp() where id=target.id;
  end if;
  if next_status is not null then
    insert into electroshop_private.commercial_audit(order_id,actor,action,detail)
    values(target.id,p_actor,'shipping_tracking_refresh',jsonb_build_object('status',next_status,'observed_at',observed));
  end if;
  return jsonb_build_object('status',coalesce(next_status,shipment.status));
end $$;
revoke all on function public.commercial_shipping_provider(uuid,text,text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.commercial_shipping_provider(uuid,text,text,uuid,jsonb) to service_role;

create function public.commercial_shipping_list(p_actor uuid,p_filter text,p_state text,p_offset integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  perform electroshop_private.assert_commercial_admin(p_actor);
  if coalesce(char_length(p_filter),0)>80 or p_offset is null or p_offset not between 0 and 20000
    or (p_state is not null and p_state not in ('ready','preparing','ready_for_dispatch','dispatched','in_transit','out_for_delivery',
      'delivered','exception','returned','picked_up','requested','review','financial_hold')) then raise check_violation; end if;
  select coalesce(jsonb_agg(to_jsonb(entry) order by entry.updated_at desc,entry.reference),'[]'::jsonb) into result from (
    select o.reference,o.delivery_method,o.payment_state,o.fulfillment_state,
      case when a.status<>'recorded' then a.status else s.status end as shipment_status,
      s.tracking_number,coalesce(s.carrier,q.carrier_name) as carrier,o.updated_at
    from electroshop_private.orders o
    left join electroshop_private.shipments s on s.order_id=o.id
    left join electroshop_private.shipping_orders q on q.order_id=o.id
    left join electroshop_private.shipping_attempts a on a.order_id=o.id
    where (o.fulfillment_state in ('ready','preparing','ready_for_dispatch','shipped','delivered') or s.order_id is not null or a.order_id is not null)
      and (p_state is null or coalesce(case when a.status<>'recorded' then a.status else s.status end,o.fulfillment_state)=p_state)
      and (p_filter is null or strpos(lower(o.reference),lower(p_filter))>0 or strpos(lower(s.tracking_number),lower(p_filter))>0)
    order by o.updated_at desc,o.reference offset p_offset limit 21
  ) entry;
  return result;
end $$;
revoke all on function public.commercial_shipping_list(uuid,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.commercial_shipping_list(uuid,text,text,integer) to service_role;

create or replace function electroshop_private.guest_snapshot(p_order electroshop_private.orders)
returns jsonb language sql stable set search_path='' as $$
  select electroshop_private.guest_snapshot_cp011(p_order) || jsonb_build_object('shipping',
    (select electroshop_private.shipping_snapshot(s) from electroshop_private.shipments s where s.order_id=p_order.id))
    || coalesce((select jsonb_build_object('shipping_service',service,'shipping_carrier',carrier_name,'estimated_days',estimated_days)
      from electroshop_private.shipping_orders where order_id=p_order.id),'{}'::jsonb)
$$;

commit;
