begin;

create table electroshop_private.inventory (
  product_id uuid primary key references public.products(id) on delete restrict,
  physical integer not null default 0 check (physical between 0 and 1000000),
  reserved integer not null default 0 check (reserved between 0 and physical),
  low_threshold integer not null default 0 check (low_threshold between 0 and 1000000),
  updated_at timestamptz not null default now()
);
create table electroshop_private.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('ES-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,16))),
  idempotency_key uuid not null unique,
  request_hash bytea not null check (octet_length(request_hash)=32),
  tracking_hash bytea not null unique check (octet_length(tracking_hash)=32),
  currency text not null default 'MXN' check (currency='MXN'),
  subtotal_cents bigint not null default 0 check (subtotal_cents>=0),
  delivery_cents integer not null check (delivery_cents>=0),
  total_cents bigint generated always as (subtotal_cents+delivery_cents) stored,
  delivery_method text not null check (delivery_method in ('pickup','manual')),
  payment_state text not null default 'pending' check (payment_state in ('pending','in_process','approved','rejected','cancelled','refunded','partially_refunded','charged_back','unknown')),
  fulfillment_state text not null default 'awaiting_payment' check (fulfillment_state in ('awaiting_payment','ready','preparing','ready_for_dispatch','shipped','delivered','cancelled','manual_review')),
  payment_winner text,
  exception_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index orders_created on electroshop_private.orders(created_at desc,id);
create index orders_expirable on electroshop_private.orders(expires_at,id) where fulfillment_state='awaiting_payment';
create table electroshop_private.order_contacts (
  order_id uuid primary key references electroshop_private.orders(id) on delete restrict,
  customer_name text not null check (char_length(customer_name) between 1 and 150),
  email text not null check (char_length(email)<=254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  phone text check (phone ~ '^[+]?[0-9]{10,15}$')
);
create index order_contact_email on electroshop_private.order_contacts(email);
create index order_contact_phone on electroshop_private.order_contacts(phone) where phone is not null;
create table electroshop_private.order_addresses (
  order_id uuid not null references electroshop_private.orders(id) on delete restrict,
  kind text not null check (kind in ('shipping','billing')),
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  state text not null check (char_length(state) between 1 and 100),
  municipality text not null check (char_length(municipality) between 1 and 100),
  neighborhood text not null check (char_length(neighborhood) between 1 and 100),
  street text not null check (char_length(street) between 1 and 120),
  exterior text not null check (char_length(exterior) between 1 and 20),
  interior text check (char_length(interior)<=20),
  instructions text check (char_length(instructions)<=200),
  primary key(order_id,kind)
);
create table electroshop_private.order_items (
  order_id uuid not null references electroshop_private.orders(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  sku text not null,
  name text not null,
  quantity integer not null check (quantity between 1 and 99),
  unit_cents integer not null check (unit_cents>=0),
  primary key(order_id,product_id)
);
create index order_items_product on electroshop_private.order_items(product_id);
create table electroshop_private.reservations (
  order_id uuid not null,
  product_id uuid not null,
  quantity integer not null check (quantity between 1 and 99),
  status text not null default 'held' check (status in ('held','released','allocated')),
  updated_at timestamptz not null default now(),
  primary key(order_id,product_id),
  foreign key(order_id,product_id) references electroshop_private.order_items(order_id,product_id) on delete restrict
);
create table electroshop_private.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references electroshop_private.inventory(product_id) on delete restrict,
  order_id uuid references electroshop_private.orders(id) on delete restrict,
  actor uuid,
  operation_id uuid unique,
  physical_delta integer not null,
  reserved_delta integer not null,
  physical_after integer not null check (physical_after>=0),
  reserved_after integer not null check (reserved_after between 0 and physical_after),
  reason text not null check (char_length(btrim(reason)) between 1 and 200),
  created_at timestamptz not null default now(),
  check (physical_delta<>0 or reserved_delta<>0)
);
create index movements_product_date on electroshop_private.inventory_movements(product_id,created_at desc);
create index movements_order on electroshop_private.inventory_movements(order_id) where order_id is not null;
create table electroshop_private.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references electroshop_private.orders(id) on delete restrict,
  provider text not null check (provider in ('mercadopago','mock')),
  preference_id text unique,
  checkout_url text,
  state text not null check (state in ('creating','ready','review')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id,provider)
);
create table electroshop_private.payments (
  provider text not null check (provider in ('mercadopago','mock')),
  provider_id text not null check (provider_id ~ '^[A-Za-z0-9_-]{1,100}$'),
  order_id uuid not null references electroshop_private.orders(id) on delete restrict,
  status text not null check (status in ('pending','in_process','approved','rejected','cancelled','refunded','partially_refunded','charged_back','unknown')),
  amount_cents bigint not null check (amount_cents>=0),
  refunded_cents bigint not null default 0 check (refunded_cents between 0 and amount_cents),
  currency text not null check (currency='MXN'),
  observed_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key(provider,provider_id)
);
create index payments_order on electroshop_private.payments(order_id);
create table electroshop_private.payment_events (
  provider text not null,
  event_id text not null check (char_length(event_id) between 1 and 150),
  provider_id text not null,
  created_at timestamptz not null default now(),
  primary key (provider,event_id)
);
create table electroshop_private.commercial_audit (
  id bigint generated always as identity primary key,
  order_id uuid references electroshop_private.orders(id) on delete restrict,
  product_id uuid references public.products(id) on delete restrict,
  actor uuid,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check ((order_id is not null) <> (product_id is not null))
);
create index commercial_audit_order on electroshop_private.commercial_audit(order_id,id);
create index commercial_audit_product on electroshop_private.commercial_audit(product_id,id);
create table electroshop_private.commercial_rate (
  bucket bytea not null check (octet_length(bucket)=32),
  window_start timestamptz not null,
  hits integer not null check (hits between 1 and 500),
  primary key(bucket,window_start)
);
create index commercial_rate_window on electroshop_private.commercial_rate(window_start);
do $$
declare relation text;
begin
  foreach relation in array array['inventory','orders','order_contacts','order_addresses','order_items','reservations',
    'inventory_movements','payment_attempts','payments','payment_events','commercial_audit','commercial_rate']
  loop
    execute format('alter table electroshop_private.%I enable row level security',relation);
    execute format('revoke all on electroshop_private.%I from public, anon, authenticated, service_role',relation);
  end loop;
end $$;

create function electroshop_private.checkout_items(p_lines jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare m record; items jsonb := '[]'; sku_count integer;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 25 then raise check_violation; end if;
  if exists(select 1 from jsonb_array_elements(p_lines) a
    where jsonb_typeof(a) is distinct from 'object' or coalesce(a->>'sku','') !~ '^[A-Z0-9][A-Z0-9-]{0,49}$'
      or coalesce(a->>'quantity','') !~ '^[1-9][0-9]?$'
      or jsonb_typeof(a->'quantity') is distinct from 'number') then raise check_violation; end if;
  select count(distinct a->>'sku') into sku_count from jsonb_array_elements(p_lines) a;
  if sku_count<>jsonb_array_length(p_lines) then raise check_violation; end if;
  for m in
    select p.id,p.sku,p.name,p.price_cents,i.physical,i.reserved,(a->>'quantity')::integer as quantity
    from jsonb_array_elements(p_lines) a
    join public.products p on p.sku=a->>'sku'
    join public.categories c on c.id=p.category_id
    join electroshop_private.inventory i on i.product_id=p.id
    where p.is_active and c.is_active and p.catalog_status='verified' and p.price_cents>0
    order by p.id for update of i for share of p,c
  loop
    if m.physical-m.reserved<m.quantity then raise exception 'Unavailable' using errcode='P0003'; end if;
    items:=items || jsonb_build_array(jsonb_build_object('product_id',m.id,'sku',m.sku,'name',m.name,'unit_cents',m.price_cents,'quantity',m.quantity));
  end loop;
  if jsonb_array_length(items)<>sku_count then raise exception 'Unavailable' using errcode='P0003'; end if;
  return items;
end $$;
revoke all on function electroshop_private.checkout_items(jsonb) from public,anon,authenticated,service_role;

create function electroshop_private.guest_snapshot(p_order electroshop_private.orders)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('reference',p_order.reference,'payment',p_order.payment_state,'fulfillment',p_order.fulfillment_state,
    'currency','MXN','subtotal_cents',p_order.subtotal_cents,'delivery_cents',p_order.delivery_cents,'total_cents',p_order.total_cents,
    'delivery_method',p_order.delivery_method,'expires_at',p_order.expires_at,
    'items', (select jsonb_agg(jsonb_build_object('sku',sku,'name',name,'quantity',quantity,'unit_cents',unit_cents) order by sku)
      from electroshop_private.order_items where order_id=p_order.id))
$$;
revoke all on function electroshop_private.guest_snapshot(electroshop_private.orders) from public,anon,authenticated,service_role;

create function public.commercial_rate_limit(p_bucket text,p_limit integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare count_hits integer;
begin
  if coalesce(p_bucket,'') !~ '^[a-f0-9]{64}$' or p_limit is null or p_limit not between 1 and 500 then raise check_violation; end if;
  insert into electroshop_private.commercial_rate(bucket,window_start,hits)
  values(decode(p_bucket,'hex'),date_trunc('minute',now()),1)
  on conflict(bucket,window_start) do update set hits=commercial_rate.hits+1 where commercial_rate.hits<p_limit returning hits into count_hits;
  return count_hits is not null;
end $$;
revoke all on function public.commercial_rate_limit(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.commercial_rate_limit(text,integer) to service_role;

create function public.commercial_guest(p_action text,p_token text,p_key uuid,p_request jsonb,p_config jsonb)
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
    return jsonb_build_object('currency','MXN','subtotal_cents',subtotal,'delivery_cents',delivery,'total_cents',subtotal+delivery,'items',items);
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
revoke all on function public.commercial_guest(text,text,uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.commercial_guest(text,text,uuid,jsonb,jsonb) to service_role;

-- Callers must hold the order row lock. All inventory rows are locked in product UUID order.
create function electroshop_private.resolve_reservations(p_order uuid,p_allocate boolean,p_reason text)
returns integer language plpgsql set search_path='' as $$
declare line record; counter electroshop_private.inventory%rowtype; count_rows integer:=0;
begin
  for line in select * from electroshop_private.reservations where order_id=p_order and status='held' order by product_id
  loop
    update electroshop_private.inventory set physical=physical-case when p_allocate then line.quantity else 0 end,
      reserved=reserved-line.quantity,updated_at=clock_timestamp()
      where product_id=line.product_id returning * into strict counter;
    update electroshop_private.reservations set status=case when p_allocate then 'allocated' else 'released' end,updated_at=clock_timestamp()
      where order_id=p_order and product_id=line.product_id;
    insert into electroshop_private.inventory_movements(product_id,order_id,physical_delta,reserved_delta,physical_after,reserved_after,reason)
      values(line.product_id,p_order,case when p_allocate then -line.quantity else 0 end,-line.quantity,counter.physical,counter.reserved,p_reason);
    count_rows:=count_rows+1;
  end loop;
  return count_rows;
end $$;
revoke all on function electroshop_private.resolve_reservations(uuid,boolean,text) from public,anon,authenticated,service_role;

create function public.commercial_expire(p_limit integer)
returns integer language plpgsql security definer set search_path='' as $$
declare item uuid; count_rows integer:=0;
begin
  if p_limit is null or p_limit not between 1 and 100 then raise check_violation; end if;
  for item in select id from electroshop_private.orders where fulfillment_state='awaiting_payment' and expires_at<=clock_timestamp()
    order by expires_at,id for update skip locked limit p_limit
  loop
    perform electroshop_private.resolve_reservations(item,false,'expired');
    update electroshop_private.orders set fulfillment_state='cancelled',exception_code='reservation_expired',updated_at=clock_timestamp() where id=item;
    insert into electroshop_private.commercial_audit(order_id,action,detail) values(item,'reservation_expired','{"fulfillment":"cancelled"}');
    count_rows:=count_rows+1;
  end loop;
  delete from electroshop_private.commercial_rate where window_start<now()-interval '1 day';
  return count_rows;
end $$;
revoke all on function public.commercial_expire(integer) from public,anon,authenticated,service_role;
grant execute on function public.commercial_expire(integer) to service_role;


create function public.commercial_inventory_adjust(p_actor uuid,p_product uuid,p_delta integer,p_threshold integer,p_reason text,p_operation uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare previous electroshop_private.commercial_audit%rowtype;
  counter electroshop_private.inventory%rowtype; request jsonb; result jsonb;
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
  update electroshop_private.inventory set physical=physical+p_delta,low_threshold=coalesce(p_threshold,low_threshold),
    updated_at=clock_timestamp() where product_id=p_product returning * into strict counter;
  if p_delta<>0 then
    insert into electroshop_private.inventory_movements(product_id,physical_delta,reserved_delta,physical_after,reserved_after,reason)
      values(p_product,p_delta,0,counter.physical,counter.reserved,btrim(p_reason));
  end if;
  result:=jsonb_build_object('physical',counter.physical,'reserved',counter.reserved,
    'available',counter.physical-counter.reserved,'low_threshold',counter.low_threshold);
  insert into electroshop_private.commercial_audit(product_id,actor,action,operation_id,detail)
    values(p_product,p_actor,'inventory_adjusted',p_operation,jsonb_build_object('request',request,'result',result));
  return result;
end $$;
revoke all on function public.commercial_inventory_adjust(uuid,uuid,integer,integer,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.commercial_inventory_adjust(uuid,uuid,integer,integer,text,uuid) to service_role;

-- Only the server can submit independently verified, normalized provider observations.
create function public.commercial_payment_event(p_provider text,p_event text,p_payment text,p_reference text,p_status text,
  p_cents bigint,p_refunded bigint,p_currency text,p_observed timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare target electroshop_private.orders%rowtype; prior electroshop_private.payments%rowtype;
  saved_event text; payment_key text; paid_state text; ship_state text; issue text; winner text;
begin
  if p_provider is null or p_provider not in ('mercadopago','mock') or coalesce(length(p_event),0) not between 1 and 150
    or p_payment is null or p_payment !~ '^[A-Za-z0-9_-]{1,100}$'
    or p_status is null or p_status not in ('pending','in_process','approved','rejected','cancelled','refunded','partially_refunded','charged_back','unknown')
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
    or (prior.status in ('approved','partially_refunded','refunded','charged_back') and p_status in ('pending','in_process','rejected','cancelled','unknown'))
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
    elsif winner<>payment_key then
      issue:='multiple_approved_payments';
      if ship_state not in ('shipped','delivered') then ship_state:='manual_review'; end if;
    end if;
  elsif p_status in ('refunded','partially_refunded','charged_back') then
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
revoke all on function public.commercial_payment_event(text,text,text,text,text,bigint,bigint,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.commercial_payment_event(text,text,text,text,text,bigint,bigint,text,timestamptz) to service_role;

commit;
