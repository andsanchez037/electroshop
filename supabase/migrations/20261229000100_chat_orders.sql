-- Pedidos que se acuerdan por chat. No apartan inventario ni registran pagos.
-- Se puede repetir sin efecto: el titular puede aplicarla desde el editor SQL.
begin;

create table if not exists electroshop_private.chat_orders (
  id uuid primary key,
  folio text not null check (folio ~ '^ES-[2-9A-HJKMNP-Z]{6}$'),
  created_at timestamptz not null default now(),
  name text not null check (length(btrim(name)) between 1 and 100),
  phone text not null check (phone ~ '^52[0-9]{10}$'),
  method text not null check (method in ('shipping','pickup')),
  zip text check (zip ~ '^[0-9]{5}$'),
  city text check (length(btrim(city)) between 1 and 80),
  items jsonb not null check (jsonb_typeof(items)='array'),
  subtotal_cents bigint not null check (subtotal_cents >= 0),
  attempts integer not null default 0,
  claimed_at timestamptz,
  notified_at timestamptz,
  check ((method='shipping' and zip is not null and city is not null) or (method='pickup' and zip is null and city is null))
);
create index if not exists chat_orders_pending on electroshop_private.chat_orders(created_at) where notified_at is null;
alter table electroshop_private.chat_orders enable row level security;
revoke all on electroshop_private.chat_orders from public,anon,authenticated,service_role;
comment on table electroshop_private.chat_orders is 'Pedidos por chat con datos de contacto. El titular define su conservación.';

-- Los nombres y precios salen del catálogo, nunca del navegador. Devuelve si ya se avisó.
create or replace function public.chat_order_register(p_key uuid,p_order jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare lines jsonb:=p_order->'items'; saved jsonb; subtotal bigint; done boolean;
begin
  if p_key is null then raise check_violation; end if;
  select notified_at is not null into done from electroshop_private.chat_orders where id=p_key;
  if found then return done; end if;
  if jsonb_typeof(lines) is distinct from 'array' or jsonb_array_length(lines) not between 1 and 50 then raise check_violation; end if;
  if exists(select 1 from jsonb_array_elements(lines) a where jsonb_typeof(a) is distinct from 'object'
      or coalesce(a->>'sku','') !~ '^[A-Z0-9][A-Z0-9-]{0,49}$' or coalesce(a->>'quantity','') !~ '^[1-9][0-9]{0,3}$')
    or (select count(distinct a->>'sku') from jsonb_array_elements(lines) a)<>jsonb_array_length(lines) then raise check_violation; end if;
  select jsonb_agg(jsonb_build_object('sku',p.sku,'name',p.name,'quantity',(l.a->>'quantity')::integer,'unit_cents',p.price_cents) order by l.n),
      sum(p.price_cents::bigint*(l.a->>'quantity')::integer)
    into saved,subtotal
    from jsonb_array_elements(lines) with ordinality l(a,n)
    join public.products p on p.sku=l.a->>'sku' and p.is_active
    join public.categories c on c.id=p.category_id and c.is_active;
  if coalesce(jsonb_array_length(saved),0)<>jsonb_array_length(lines) then
    raise exception 'Unavailable product' using errcode='P0003';
  end if;
  insert into electroshop_private.chat_orders(id,folio,name,phone,method,zip,city,items,subtotal_cents)
    values(p_key,p_order->>'folio',p_order->>'name',p_order->>'phone',p_order->>'method',p_order->>'zip',p_order->>'city',saved,subtotal)
    on conflict(id) do nothing;
  return false;
end $$;

-- Reclama el pedido actual y hasta dos avisos anteriores que fallaron.
create or replace function public.chat_order_claim(p_key uuid)
returns jsonb language sql security definer set search_path='' as $$
  with chosen as (
    select id from electroshop_private.chat_orders
    where notified_at is null and attempts<10 and (claimed_at is null or claimed_at<clock_timestamp()-interval '1 minute')
    order by (id=p_key) desc,created_at limit 3 for update skip locked
  ), claimed as (
    update electroshop_private.chat_orders o set claimed_at=clock_timestamp(),attempts=o.attempts+1
    from chosen where o.id=chosen.id returning o.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'folio',folio,'name',name,'phone',phone,'method',method,'zip',zip,'city',city,
    'items',items,'subtotal_cents',subtotal_cents) order by (id=p_key) desc,created_at),'[]'::jsonb) from claimed;
$$;

create or replace function public.chat_order_notified(p_key uuid)
returns boolean language sql security definer set search_path='' as $$
  with done as (update electroshop_private.chat_orders set notified_at=clock_timestamp() where id=p_key and notified_at is null returning 1)
  select exists(select 1 from done);
$$;

revoke all on function public.chat_order_register(uuid,jsonb) from public,anon,authenticated,service_role;
revoke all on function public.chat_order_claim(uuid) from public,anon,authenticated,service_role;
revoke all on function public.chat_order_notified(uuid) from public,anon,authenticated,service_role;
grant execute on function public.chat_order_register(uuid,jsonb) to service_role;
grant execute on function public.chat_order_claim(uuid) to service_role;
grant execute on function public.chat_order_notified(uuid) to service_role;

commit;
