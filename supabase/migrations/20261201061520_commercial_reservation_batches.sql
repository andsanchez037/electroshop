begin;

create or replace function electroshop_private.guest_snapshot(p_order electroshop_private.orders)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('reference',p_order.reference,'payment',p_order.payment_state,'fulfillment',p_order.fulfillment_state,
    'currency','MXN','subtotal_cents',p_order.subtotal_cents,'delivery_cents',p_order.delivery_cents,'total_cents',p_order.total_cents,
    'created_at',p_order.created_at,'delivery_method',p_order.delivery_method,'expires_at',p_order.expires_at,
    'items', (select jsonb_agg(jsonb_build_object('sku',sku,'name',name,'quantity',quantity,'unit_cents',unit_cents) order by sku)
      from electroshop_private.order_items where order_id=p_order.id))
$$;

create or replace function public.commercial_guest(p_action text,p_token text,p_key uuid,p_request jsonb,p_config jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  saved electroshop_private.orders%rowtype;
  quantity_line record;
  counter electroshop_private.inventory%rowtype;
  items jsonb; subtotal bigint; delivery integer; minutes integer;
  request_hash bytea; token_hash bytea; method text := p_request->>'method';
  address jsonb := p_request->'address';
begin
  if p_action in ('get','create') then
    if coalesce(p_token,'') !~ '^[a-f0-9]{64}$' then raise insufficient_privilege; end if;
    token_hash:=sha256(convert_to(p_token,'UTF8'));
  end if;
  if p_action='get' then
    select * into strict saved from electroshop_private.orders where tracking_hash=token_hash;
    return electroshop_private.guest_snapshot(saved);
  end if;
  if p_action is null or p_action not in ('create','quote') then raise check_violation; end if;
  if p_action='create' then
    if p_key is null then raise check_violation; end if;
    perform pg_advisory_xact_lock(hashtextextended(p_key::text,8199));
    request_hash:=sha256(convert_to(p_request::text,'UTF8'));
    select * into saved from electroshop_private.orders where idempotency_key=p_key;
    if found then
      if saved.tracking_hash<>token_hash or saved.request_hash<>request_hash then raise unique_violation; end if;
      return electroshop_private.guest_snapshot(saved);
    end if;
  end if;
  if method='pickup' and p_config->'pickup'='true'::jsonb then delivery:=0;
  elsif method='manual' and coalesce(p_config->>'delivery_cents','') ~ '^[0-9]{1,8}$' then delivery:=(p_config->>'delivery_cents')::integer;
  else raise check_violation; end if;
  items:=electroshop_private.checkout_items(p_request->'items');
  select sum(x.quantity::bigint*x.unit_cents) into subtotal
    from jsonb_to_recordset(items) x(quantity integer,unit_cents integer);
  if p_action='quote' then
    return jsonb_build_object('currency','MXN','subtotal_cents',subtotal,'delivery_cents',delivery,'total_cents',subtotal+delivery,'items',
      (select jsonb_agg(value-'product_id' order by value->>'sku') from jsonb_array_elements(items)));
  end if;
  if coalesce(p_config->>'reservation_minutes','') !~ '^[0-9]{1,2}$' then raise check_violation; end if;
  minutes:=(p_config->>'reservation_minutes')::integer;
  if minutes not between 1 and 60 then raise check_violation; end if;
  insert into electroshop_private.orders(idempotency_key,request_hash,tracking_hash,subtotal_cents,delivery_cents,delivery_method,expires_at)
    values(p_key,request_hash,token_hash,subtotal,delivery,method,clock_timestamp()+make_interval(mins=>minutes))
    returning * into saved;
  insert into electroshop_private.order_contacts(order_id,customer_name,email,phone) values
    (saved.id,btrim(p_request->>'name'),lower(btrim(p_request->>'email')),case when method='manual' then p_request->>'phone' end);
  if method='manual' then
    if p_request->>'phone' is null then raise check_violation; end if;
    insert into electroshop_private.order_addresses(order_id,kind,postal_code,state,municipality,neighborhood,street,exterior,interior,instructions)
      values(saved.id,'shipping',address->>'postal_code',address->>'state',address->>'municipality',address->>'neighborhood',
        address->>'street',address->>'exterior',address->>'interior',address->>'instructions');
  end if;
  for quantity_line in select * from jsonb_to_recordset(items) x(product_id uuid,sku text,name text,unit_cents integer,quantity integer) order by product_id
  loop
    update electroshop_private.inventory set reserved=reserved+quantity_line.quantity,updated_at=clock_timestamp()
      where product_id=quantity_line.product_id returning * into strict counter;
    insert into electroshop_private.order_items(order_id,product_id,sku,name,quantity,unit_cents)
      values(saved.id,quantity_line.product_id,quantity_line.sku,quantity_line.name,quantity_line.quantity,quantity_line.unit_cents);
    insert into electroshop_private.reservations(order_id,product_id,quantity) values(saved.id,quantity_line.product_id,quantity_line.quantity);
    insert into electroshop_private.inventory_movements(product_id,order_id,physical_delta,reserved_delta,physical_after,reserved_after,reason)
      values(quantity_line.product_id,saved.id,0,quantity_line.quantity,counter.physical,counter.reserved,'order_reserved');
  end loop;
  insert into electroshop_private.commercial_audit(order_id,action,detail)
    values(saved.id,'order_created',jsonb_build_object('fulfillment','awaiting_payment','total_cents',saved.total_cents));
  return electroshop_private.guest_snapshot(saved);
end $$;

create or replace function public.commercial_expire(p_limit integer)
returns integer language plpgsql security definer set search_path='' as $$
declare batch uuid[]; item uuid; count_rows integer:=0;
begin
  if p_limit is null or p_limit not between 1 and 100 then raise check_violation; end if;
  select array(select id from electroshop_private.orders where fulfillment_state='awaiting_payment' and expires_at<=clock_timestamp()
    order by expires_at,id for update skip locked limit p_limit) into batch;
  -- Acquire the union of inventory locks in global order before expiring individual orders.
  perform i.product_id from electroshop_private.inventory i
    where exists(select 1 from electroshop_private.reservations r where r.order_id=any(batch)
      and r.product_id=i.product_id and r.status='held')
    order by i.product_id for update of i;
  foreach item in array batch
  loop
    perform electroshop_private.resolve_reservations(item,false,'expired');
    update electroshop_private.orders set fulfillment_state='cancelled',exception_code='reservation_expired',updated_at=clock_timestamp() where id=item;
    insert into electroshop_private.commercial_audit(order_id,action,detail) values(item,'reservation_expired','{"fulfillment":"cancelled"}');
    count_rows:=count_rows+1;
  end loop;
  delete from electroshop_private.commercial_rate where window_start<now()-interval '1 day';
  return count_rows;
end $$;

commit;
