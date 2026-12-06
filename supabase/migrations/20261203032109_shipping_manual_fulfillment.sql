begin;

create table electroshop_private.shipments (
  order_id uuid primary key references electroshop_private.orders(id),
  method text not null check (method in ('manual','pickup')),
  carrier text check (char_length(carrier) between 1 and 80),
  tracking_number text check (tracking_number ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$'),
  status text not null check (status in ('ready','dispatched','in_transit','out_for_delivery','delivered','exception','returned','picked_up')),
  weight_g integer check (weight_g between 1 and 100000),
  length_cm integer check (length_cm between 1 and 300),
  width_cm integer check (width_cm between 1 and 300),
  height_cm integer check (height_cm between 1 and 300),
  dispatched_at timestamptz,
  delivered_at timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  check (num_nonnulls(weight_g,length_cm,width_cm,height_cm) in (0,4)),
  check (method<>'pickup' or (status in ('ready','picked_up') and carrier is null and tracking_number is null)),
  check (method<>'manual' or status<>'picked_up'),
  check ((carrier is null)=(tracking_number is null))
);
alter table electroshop_private.shipments enable row level security;
revoke all on electroshop_private.shipments from public,anon,authenticated,service_role;

-- Call while holding the order row lock used by the payment observation and reconciliation paths.
create function electroshop_private.assert_fulfillment_eligible(p_order electroshop_private.orders)
returns void language plpgsql set search_path='' as $$
begin
  if p_order.payment_state<>'approved' or p_order.exception_code is not null
    or exists (select 1 from electroshop_private.payment_exceptions where order_id=p_order.id and resolved_at is null)
    or not exists (select 1 from electroshop_private.payments p
      where p.order_id=p_order.id and p.provider||':'||p.provider_id=p_order.payment_winner
        and p.status='approved' and p.refunded_cents=0 and p.amount_cents=p_order.total_cents and p.currency=p_order.currency)
    or exists (select 1 from electroshop_private.commercial_audit where order_id=p_order.id and action='refund_request')
  then raise exception 'Payment hold' using errcode='P0102'; end if;

  if not exists (select 1 from electroshop_private.order_items where order_id=p_order.id)
    or exists (
      select 1 from
        (select product_id,quantity from electroshop_private.order_items where order_id=p_order.id) i
        full join (select product_id,quantity,status from electroshop_private.reservations where order_id=p_order.id) r using(product_id)
        where i.quantity is distinct from r.quantity or r.status is distinct from 'allocated'
    ) or exists (
      select 1 from electroshop_private.order_items i where i.order_id=p_order.id and not exists (
        select 1 from electroshop_private.inventory_movements m where m.order_id=p_order.id and m.product_id=i.product_id
          and m.reason='payment_approved' and m.physical_delta=-i.quantity and m.reserved_delta=-i.quantity
      )
    ) then raise exception 'Allocation hold' using errcode='P0003'; end if;
end $$;
revoke all on function electroshop_private.assert_fulfillment_eligible(electroshop_private.orders) from public,anon,authenticated,service_role;

create function electroshop_private.shipping_snapshot(p_shipment electroshop_private.shipments)
returns jsonb language sql stable set search_path='' as $$
  select case when p_shipment.order_id is not null then jsonb_build_object(
    'status',p_shipment.status,'carrier',p_shipment.carrier,'tracking_number',p_shipment.tracking_number,
    'dispatched_at',p_shipment.dispatched_at,'delivered_at',p_shipment.delivered_at) end
$$;
revoke all on function electroshop_private.shipping_snapshot(electroshop_private.shipments) from public,anon,authenticated,service_role;

create function public.commercial_shipping_manual(p_actor uuid,p_reference text,p_action text,p_operation uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target electroshop_private.orders; shipment electroshop_private.shipments; replay electroshop_private.commercial_audit;
  next_status text; next_fulfillment text; result jsonb; stamp timestamptz:=clock_timestamp();
begin
  perform electroshop_private.assert_commercial_admin(p_actor);
  if coalesce(p_reference,'') !~ '^ES-[A-F0-9]{16}$' then raise check_violation; end if;
  if p_action='read' then
    select s.* into shipment from electroshop_private.shipments s join electroshop_private.orders o on o.id=s.order_id
      where o.reference=p_reference;
    return electroshop_private.shipping_snapshot(shipment);
  end if;
  if p_operation is null or p_action is null or p_action not in
    ('register','dispatch','in_transit','out_for_delivery','deliver','exception','return','pickup')
    or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>2048
  then raise check_violation; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_operation::text,815));
  select * into strict target from electroshop_private.orders where reference=p_reference for update;
  select * into replay from electroshop_private.commercial_audit where operation_id=p_operation;
  if found then
    if replay.actor is distinct from p_actor or replay.order_id<>target.id or replay.action<>'shipping_'||p_action
      or replay.detail->'request' is distinct from p_data then raise unique_violation; end if;
    return replay.detail->'result';
  end if;
  select * into shipment from electroshop_private.shipments where order_id=target.id;

  if p_action in ('register','dispatch','pickup') then
    perform electroshop_private.assert_fulfillment_eligible(target);
    if target.fulfillment_state<>'ready_for_dispatch' then raise check_violation; end if;
  end if;
  if p_action='register' then
    if shipment.order_id is not null or target.delivery_method<>'manual' then raise check_violation; end if;
    insert into electroshop_private.shipments(order_id,method,status,carrier,tracking_number,weight_g,length_cm,width_cm,height_cm)
      values(target.id,'manual','ready',p_data->>'carrier',p_data->>'tracking_number',
        (p_data->>'weight_g')::integer,(p_data->>'length_cm')::integer,(p_data->>'width_cm')::integer,(p_data->>'height_cm')::integer)
      returning * into shipment;
  elsif p_action='pickup' then
    if target.delivery_method<>'pickup' or shipment.order_id is not null then raise check_violation; end if;
    insert into electroshop_private.shipments(order_id,method,status,delivered_at)
      values(target.id,'pickup','picked_up',stamp) returning * into shipment;
    next_fulfillment:='delivered';
  else
    if shipment.order_id is null or shipment.method<>'manual' then raise check_violation; end if;
    next_status:=case
      when p_action='dispatch' and shipment.status='ready' then 'dispatched'
      when p_action='in_transit' and shipment.status in ('dispatched','exception') then 'in_transit'
      when p_action='out_for_delivery' and shipment.status in ('dispatched','in_transit','exception') then 'out_for_delivery'
      when p_action='deliver' and shipment.status in ('dispatched','in_transit','out_for_delivery','exception') then 'delivered'
      when p_action='exception' and shipment.status in ('dispatched','in_transit','out_for_delivery') then 'exception'
      when p_action='return' and shipment.status in ('dispatched','in_transit','out_for_delivery','exception') then 'returned'
    end;
    if next_status is null then raise check_violation; end if;
    if p_action='dispatch' then next_fulfillment:='shipped'; end if;
    if p_action='deliver' then next_fulfillment:='delivered'; end if;
    update electroshop_private.shipments set status=next_status,updated_at=stamp,
      dispatched_at=case when p_action='dispatch' then stamp else dispatched_at end,
      delivered_at=case when p_action='deliver' then stamp else delivered_at end where order_id=target.id returning * into shipment;
  end if;
  if next_fulfillment is not null then
    update electroshop_private.orders set fulfillment_state=next_fulfillment,updated_at=stamp where id=target.id;
  end if;
  result:=electroshop_private.shipping_snapshot(shipment);
  insert into electroshop_private.commercial_audit(order_id,actor,action,operation_id,detail)
    values(target.id,p_actor,'shipping_'||p_action,p_operation,jsonb_build_object('request',p_data,'result',result));
  return result;
end $$;
revoke all on function public.commercial_shipping_manual(uuid,text,text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.commercial_shipping_manual(uuid,text,text,uuid,jsonb) to service_role;

alter function electroshop_private.guest_snapshot(electroshop_private.orders) rename to guest_snapshot_cp011;
create function electroshop_private.guest_snapshot(p_order electroshop_private.orders)
returns jsonb language sql stable set search_path='' as $$
  select electroshop_private.guest_snapshot_cp011(p_order) || jsonb_build_object('shipping',
    (select electroshop_private.shipping_snapshot(s) from electroshop_private.shipments s where s.order_id=p_order.id))
$$;
revoke all on function electroshop_private.guest_snapshot(electroshop_private.orders) from public,anon,authenticated,service_role;

commit;
