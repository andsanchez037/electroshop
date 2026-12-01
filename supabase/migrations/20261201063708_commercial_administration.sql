begin;

create index orders_operational_filter on electroshop_private.orders(payment_state,fulfillment_state,created_at desc);
create index order_contacts_email on electroshop_private.order_contacts(email);
create index order_contacts_phone on electroshop_private.order_contacts(phone) where phone is not null;
create index payments_created on electroshop_private.payments(created_at desc,provider_id);

create function electroshop_private.assert_commercial_admin(p_actor uuid)
returns void language plpgsql set search_path='' as $$
begin
  perform 1 from public.admin_users where user_id=p_actor for key share;
  if not found then raise insufficient_privilege; end if;
end $$;
revoke all on function electroshop_private.assert_commercial_admin(uuid) from public,anon,authenticated,service_role;

create function public.commercial_admin_read(p_actor uuid,p_action text,p_params jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare filter text:=lower(btrim(coalesce(p_params->>'filter','')));
  start_date date:=(p_params->>'start')::date; end_date date:=(p_params->>'end')::date;
  skip integer:=coalesce((p_params->>'offset')::integer,0);
  pay text:=p_params->>'payment'; ship text:=p_params->>'fulfillment';
  latest boolean:=coalesce(p_params->>'sort','recent')='recent';
  target electroshop_private.orders%rowtype; product uuid; result jsonb;
begin
  perform electroshop_private.assert_commercial_admin(p_actor);
  if length(filter)>254 or skip not between 0 and 20000 or (start_date is not null and end_date is not null and end_date<start_date)
    or coalesce(p_params->>'sort','recent') not in ('recent','oldest')
    or (pay is not null and pay not in ('pending','in_process','approved','rejected','cancelled','refunded','partially_refunded','disputed','charged_back','unknown'))
    or (ship is not null and ship not in ('awaiting_payment','ready','preparing','ready_for_dispatch','shipped','delivered','cancelled','manual_review'))
  then raise check_violation; end if;

  case p_action
  when 'overview' then
    with selected as (
      select * from electroshop_private.orders where
        (start_date is null or created_at>=start_date::timestamp at time zone 'UTC')
        and (end_date is null or created_at<(end_date+1)::timestamp at time zone 'UTC')
    ), stock as (
      select coalesce(i.physical-i.reserved,0) available,coalesce(i.low_threshold,0) threshold
      from public.products p join public.categories c on c.id=p.category_id
      left join electroshop_private.inventory i on i.product_id=p.id
      where p.catalog_status='verified' and p.is_active and c.is_active
    ), finances as (
      select p.* from electroshop_private.payments p where
        (start_date is null or p.created_at>=start_date::timestamp at time zone 'UTC')
        and (end_date is null or p.created_at<(end_date+1)::timestamp at time zone 'UTC')
    ), monetary as (
      select count(*) filter (where status in ('approved','partially_refunded','refunded','disputed','charged_back')) as verified,
        coalesce(sum(amount_cents) filter (where status in ('approved','partially_refunded','refunded','disputed','charged_back')),0) as gross,
        coalesce(sum(refunded_cents),0) as refunds,
        count(*) filter (where status in ('unknown','disputed','charged_back')) as exceptions
      from finances
    )
    select jsonb_build_object('orders',(select count(*) from selected),'verified',monetary.verified,
      'pending',(select count(*) from selected where payment_state in ('pending','in_process') and fulfillment_state='awaiting_payment' and expires_at>clock_timestamp()),
      'ready',(select count(*) from selected where fulfillment_state='ready'),
      'review',(select count(*) from selected where fulfillment_state='manual_review' or exception_code in ('multiple_approved_payments','approved_without_reservation')),
      'low',(select count(*) from stock where available>0 and available<=threshold),
      'unavailable',(select count(*) from stock where available=0),
      'gross',monetary.gross,'refunds',monetary.refunds,
      'net',case when monetary.exceptions=0 then monetary.gross-monetary.refunds else null end)
    into result from monetary;
  when 'orders', 'customers' then
    if p_action='customers' and filter !~ '^([^\s@]+@[^\s@]+\.[^\s@]+|\+?[0-9]{10,15})$' then raise check_violation; end if;
    select coalesce(jsonb_agg(to_jsonb(page)),'[]'::jsonb) into result from (
      select o.reference,o.created_at,c.customer_name,o.payment_state,o.fulfillment_state,o.total_cents,o.currency
      from electroshop_private.orders o join electroshop_private.order_contacts c on c.order_id=o.id
      where (case when p_action='customers' then c.email=filter or ltrim(c.phone,'+')=ltrim(filter,'+')
        else filter='' or strpos(lower(o.reference||' '||c.customer_name),filter)>0 end)
        and (pay is null or o.payment_state=pay) and (ship is null or o.fulfillment_state=ship)
        and (start_date is null or o.created_at>=start_date::timestamp at time zone 'UTC')
        and (end_date is null or o.created_at<(end_date+1)::timestamp at time zone 'UTC')
      order by case when latest then o.created_at end desc,case when not latest then o.created_at end asc,o.reference
      offset skip limit 21
    ) page;
  when 'detail' then
    select * into strict target from electroshop_private.orders where reference=p_params->>'reference';
    result:=electroshop_private.guest_snapshot(target) || jsonb_build_object('exception',target.exception_code,
      'contact',(select jsonb_build_object('name',customer_name,'email',email,'phone',phone)
        from electroshop_private.order_contacts where order_id=target.id),
      'address',(select to_jsonb(a)-'order_id'-'kind' from electroshop_private.order_addresses a where order_id=target.id and kind='shipping'),
      'reservation',(select coalesce(jsonb_object_agg(status,quantity),'{}'::jsonb) from (
        select status,sum(quantity) quantity from electroshop_private.reservations where order_id=target.id group by status) counts),
      'attempts',(select coalesce(jsonb_agg(jsonb_build_object('provider',provider,'state',state,'preference_id',preference_id,
        'environment',environment,'created_at',created_at,'updated_at',updated_at) order by created_at desc),'[]'::jsonb)
        from electroshop_private.payment_attempts where order_id=target.id),
      'payments',(select coalesce(jsonb_agg(to_jsonb(p)-'order_id' order by observed_at desc),'[]'::jsonb)
        from electroshop_private.payments p where order_id=target.id),
      'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.id desc),'[]'::jsonb) from (
        select id,actor,action,detail,created_at from electroshop_private.commercial_audit where order_id=target.id order by id desc
        offset skip limit 21) h),
      'can_cancel',target.fulfillment_state='awaiting_payment' and target.payment_state='pending'
        and not exists(select 1 from electroshop_private.payments where order_id=target.id)
        and (target.expires_at<=clock_timestamp() or not exists(select 1 from electroshop_private.payment_attempts where order_id=target.id)));
  when 'inventory' then
    select coalesce(jsonb_agg(to_jsonb(page)),'[]'::jsonb) into result from (
      select p.id,p.sku,p.name,(p.is_active and c.is_active) as active,coalesce(i.physical,0) physical,
        coalesce(i.reserved,0) reserved,coalesce(i.physical-i.reserved,0) available,coalesce(i.low_threshold,0) low_threshold
      from public.products p join public.categories c on c.id=p.category_id
      left join electroshop_private.inventory i on i.product_id=p.id
      where p.catalog_status='verified' and (filter='' or strpos(lower(p.sku||' '||p.name),filter)>0)
      order by p.sku offset skip limit 21
    ) page;
  when 'movements' then
    product:=(p_params->>'product')::uuid;
    if product is null then raise check_violation; end if;
    select coalesce(jsonb_agg(to_jsonb(page)),'[]'::jsonb) into result from (
      select m.id,m.actor,m.physical_delta,m.reserved_delta,m.physical_after,m.reserved_after,m.reason,m.created_at,o.reference
      from electroshop_private.inventory_movements m left join electroshop_private.orders o on o.id=m.order_id
      where m.product_id=product order by m.created_at desc,m.id desc offset skip limit 21
    ) page;
  when 'payments' then
    select coalesce(jsonb_agg(to_jsonb(page)),'[]'::jsonb) into result from (
      select p.provider,p.provider_id,p.status,p.amount_cents,p.refunded_cents,p.currency,p.created_at,p.observed_at,o.reference,o.exception_code
      from electroshop_private.payments p join electroshop_private.orders o on o.id=p.order_id
      where (pay is null or p.status=pay) and (filter='' or strpos(lower(o.reference),filter)>0 or lower(p.provider_id)=filter)
        and (start_date is null or p.created_at>=start_date::timestamp at time zone 'UTC')
        and (end_date is null or p.created_at<(end_date+1)::timestamp at time zone 'UTC')
      order by case when latest then p.created_at end desc,case when not latest then p.created_at end asc,p.provider,p.provider_id
      offset skip limit 21
    ) page;
  else raise check_violation;
  end case;
  return result;
end $$;
revoke all on function public.commercial_admin_read(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.commercial_admin_read(uuid,text,jsonb) to service_role;


create function public.commercial_admin_mutate(p_actor uuid,p_action text,p_reference text,p_operation uuid,p_note text,p_payment text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target electroshop_private.orders%rowtype;
  replay electroshop_private.commercial_audit%rowtype;
  note text:=nullif(btrim(p_note),''); request jsonb; response jsonb;
  next_state text; next_exception text;
begin
  perform electroshop_private.assert_commercial_admin(p_actor);
  if p_action is null or p_action not in ('prepare','ready_dispatch','cancel','flag_review','note','refund_request','reconcile_claim')
    or p_operation is null or p_reference is null or (note is not null and length(note)>200)
    or (p_action in ('cancel','flag_review','note','refund_request') and note is null)
    or (p_action='reconcile_claim' and coalesce(p_payment,'') !~ '^[0-9]{1,20}$')
  then raise check_violation; end if;
  select * into strict target from electroshop_private.orders where reference=p_reference;
  request:=jsonb_build_object('note',note,'payment',p_payment);
  perform pg_advisory_xact_lock(hashtextextended(p_operation::text,8213));
  select * into replay from electroshop_private.commercial_audit where operation_id=p_operation;
  if found then
    if replay.actor is distinct from p_actor or replay.order_id is distinct from target.id or replay.action<>p_action
      or replay.detail->'request' is distinct from request then raise unique_violation; end if;
    return replay.detail->'result';
  end if;
  select * into strict target from electroshop_private.orders where id=target.id for update;
  next_state:=target.fulfillment_state;
  next_exception:=target.exception_code;
  if p_action in ('prepare','ready_dispatch') then
    if target.payment_state<>'approved' or target.exception_code is not null
      or target.fulfillment_state<>(case when p_action='prepare' then 'ready' else 'preparing' end)
    then raise check_violation; end if;
    next_state:=case when p_action='prepare' then 'preparing' else 'ready_for_dispatch' end;
  elsif p_action='cancel' then
    if target.payment_state<>'pending' or target.fulfillment_state<>'awaiting_payment'
      or exists(select 1 from electroshop_private.payments where order_id=target.id)
      or (target.expires_at>clock_timestamp() and exists(select 1 from electroshop_private.payment_attempts where order_id=target.id))
    then raise check_violation; end if;
    perform electroshop_private.resolve_reservations(target.id,false,'admin_cancelled');
    next_state:='cancelled';
    next_exception:='cancelled_by_admin';
  elsif p_action='flag_review' then
    if target.fulfillment_state in ('shipped','delivered','cancelled') then raise check_violation; end if;
    perform electroshop_private.resolve_reservations(target.id,false,'admin_review');
    next_state:='manual_review';
    next_exception:=coalesce(target.exception_code,'admin_review');
  elsif p_action='refund_request' then
    if target.payment_state not in ('approved','partially_refunded') or target.payment_winner is null then raise check_violation; end if;
  end if;

  if next_state<>target.fulfillment_state or next_exception is distinct from target.exception_code then
    update electroshop_private.orders set fulfillment_state=next_state,exception_code=next_exception,updated_at=clock_timestamp()
      where id=target.id;
  end if;
  response:=jsonb_build_object('reference',target.reference,'payment',target.payment_state,'fulfillment',next_state);
  insert into electroshop_private.commercial_audit(order_id,actor,action,operation_id,detail)
    values(target.id,p_actor,p_action,p_operation,jsonb_build_object('request',request,'before',target.fulfillment_state,
      'after',next_state,'payment',target.payment_state,'result',response));
  return response;
end $$;
revoke all on function public.commercial_admin_mutate(uuid,text,text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.commercial_admin_mutate(uuid,text,text,uuid,text,text) to service_role;

create function public.commercial_admin_reconcile(p_actor uuid,p_operation uuid,p_result jsonb)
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
  if p_result->>'payment' is distinct from request.detail#>>'{request,payment}'
    or p_result->>'reference' is distinct from target.reference then raise check_violation; end if;
  outcome:=public.checkout_pro_observe(p_result->>'environment',p_result->>'provider','admin:'||p_operation::text,
    p_result->>'payment',target.reference,p_result->>'status',(p_result->>'cents')::bigint,(p_result->>'refund')::bigint,
    'MXN',(p_result->>'observed')::timestamptz);
  insert into electroshop_private.commercial_audit(order_id,actor,action,detail)
    values(target.id,p_actor,'reconciled',jsonb_build_object('operation',p_operation,'outcome',outcome,'status',p_result->>'status'));
  return outcome;
end $$;
revoke all on function public.commercial_admin_reconcile(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.commercial_admin_reconcile(uuid,uuid,jsonb) to service_role;

create or replace function public.commercial_inventory_adjust(p_actor uuid,p_product uuid,p_delta integer,p_threshold integer,p_reason text,p_operation uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous electroshop_private.commercial_audit%rowtype;
  counter electroshop_private.inventory%rowtype; before_change electroshop_private.inventory%rowtype; request jsonb; result jsonb;
begin
  perform 1 from public.admin_users where user_id=p_actor for key share;
  if not found then raise insufficient_privilege; end if;
  if p_product is null or p_operation is null or p_delta is null or p_delta not between -1000000 and 1000000
    or (p_threshold is not null and p_threshold not between 0 and 1000000)
    or (p_delta=0 and p_threshold is null) or coalesce(length(btrim(p_reason)),0) not between 1 and 200
  then raise check_violation; end if;
  request:=jsonb_build_object('delta',p_delta,'threshold',p_threshold,'reason',btrim(p_reason));
  perform pg_advisory_xact_lock(hashtextextended(p_operation::text,1389));
  select * into previous from electroshop_private.commercial_audit where operation_id=p_operation;
  if found then
    if previous.actor<>p_actor or previous.product_id<>p_product or previous.detail->'request'<>request
    then raise unique_violation; end if;
    return previous.detail->'result';
  end if;
  perform 1 from public.products where id=p_product and catalog_status='verified' for key share;
  if not found then raise no_data_found; end if;
  insert into electroshop_private.inventory(product_id) values(p_product) on conflict do nothing;
  select * into strict before_change from electroshop_private.inventory where product_id=p_product for update;
  update electroshop_private.inventory set physical=physical+p_delta,low_threshold=coalesce(p_threshold,low_threshold),
    updated_at=clock_timestamp() where product_id=p_product returning * into strict counter;
  if p_delta<>0 then
    insert into electroshop_private.inventory_movements(product_id,actor,physical_delta,reserved_delta,physical_after,reserved_after,reason)
      values(p_product,p_actor,p_delta,0,counter.physical,counter.reserved,btrim(p_reason));
  end if;
  result:=jsonb_build_object('physical',counter.physical,'reserved',counter.reserved,
    'available',counter.physical-counter.reserved,'low_threshold',counter.low_threshold);
  insert into electroshop_private.commercial_audit(product_id,actor,action,operation_id,detail)
    values(p_product,p_actor,'inventory_adjusted',p_operation,jsonb_build_object('request',request,'result',result,
      'before',jsonb_build_object('physical',before_change.physical,'reserved',before_change.reserved,'threshold',before_change.low_threshold)));
  return result;
end $$;

commit;
