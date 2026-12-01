begin;

alter table public.products
  add column currency text not null default 'MXN' check (currency = 'MXN'),
  add column catalog_status text not null default 'reference' check (catalog_status in ('reference','verified')),
  add column brand text check (char_length(btrim(brand)) between 1 and 100),
  add column manufacturer_model text check (char_length(btrim(manufacturer_model)) between 1 and 120);
comment on column public.products.stock_demo is 'Existencias de referencia. No representa inventario transaccional, incluso en fichas verificadas.';

create table public.product_specifications (
  product_id uuid not null references public.products(id) on delete cascade,
  position smallint not null check (position between 0 and 23),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  value text not null check (char_length(btrim(value)) between 1 and 300),
  primary key (product_id, position)
);
create unique index product_specs_label on public.product_specifications (product_id, lower(btrim(label)));

create table public.product_media (
  id uuid primary key,
  product_id uuid not null references public.products(id) on delete restrict,
  position smallint not null check (position between 0 and 5),
  cloud_name text not null check (cloud_name ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  public_id text not null unique check (public_id ~ '^electroshop/(development|staging|production)/[0-9a-f-]{36}/[0-9a-f-]{36}$'),
  asset_id text not null unique check (asset_id ~ '^[a-zA-Z0-9_-]{16,100}$'),
  resource_type text not null check (resource_type = 'image'),
  version bigint not null check (version between 1 and 999999999999),
  format text not null check (format in ('jpg','png','webp')),
  width integer not null check (width between 1 and 6000),
  height integer not null check (height between 1 and 6000 and width::bigint * height <= 24000000),
  bytes integer not null check (bytes between 1 and 4194304),
  alt_text text not null check (char_length(btrim(alt_text)) between 1 and 180),
  unique (product_id, position) deferrable initially deferred,
  check (split_part(public_id, '/', 3) = product_id::text and split_part(public_id, '/', 4) = id::text)
);
comment on column public.product_media.position is 'Position zero is preferred. The lowest existing position is the primary image.';

create table electroshop_private.product_media_operations (
  id uuid primary key,
  product_id uuid not null references public.products(id) on delete restrict,
  public_id text not null unique check (public_id ~ '^electroshop/(development|staging|production)/[0-9a-f-]{36}/[0-9a-f-]{36}$'),
  cloud_name text not null check (cloud_name ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  kind text not null check (kind in ('upload','cleanup')),
  created_at timestamptz not null default now(),
  actor uuid not null,
  replaces uuid,
  alt_text text check (char_length(btrim(alt_text)) between 1 and 180),
  check (split_part(public_id, '/', 3) = product_id::text and split_part(public_id, '/', 4) = id::text),
  check (kind <> 'upload' or alt_text is not null)
);
create index product_media_operations_product on electroshop_private.product_media_operations(product_id);
create unique index product_media_single_upload on electroshop_private.product_media_operations(product_id) where kind = 'upload';

create table electroshop_private.retired_media_ids (id uuid primary key);
alter table electroshop_private.retired_media_ids enable row level security;
revoke all on electroshop_private.retired_media_ids from public, anon, authenticated, service_role;

alter table public.product_media enable row level security;
alter table public.product_specifications enable row level security;
alter table electroshop_private.product_media_operations enable row level security;
revoke all on table public.product_media, public.product_specifications, electroshop_private.product_media_operations from public, anon, authenticated, service_role;
grant select on public.product_media, public.product_specifications to anon, authenticated;
grant insert, update, delete on public.product_specifications to authenticated;
create policy media_read on public.product_media for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy specifications_read on public.product_specifications for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy specifications_admin_write on public.product_specifications for all to authenticated
  using ((select electroshop_private.is_admin())) with check ((select electroshop_private.is_admin()));

create function public.save_commercial_product(p_id uuid, p_product jsonb, p_specs jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare result uuid;
begin
  if not public.current_user_is_admin() then raise insufficient_privilege; end if;
  if jsonb_typeof(p_specs) is distinct from 'array' or jsonb_array_length(p_specs) > 24 then raise check_violation; end if;
  if p_id is null then
    insert into public.products(sku,name,description,category_id,price_cents,stock_demo,is_active,catalog_status,brand,manufacturer_model)
      values (p_product->>'sku',p_product->>'name',p_product->>'description',p_product->>'category_id',
        (p_product->>'price_cents')::integer,(p_product->>'stock_demo')::integer,(p_product->>'is_active')::boolean,
        p_product->>'catalog_status',p_product->>'brand',p_product->>'manufacturer_model') returning id into result;
  else
    update public.products set sku=p_product->>'sku',name=p_product->>'name',description=p_product->>'description',
      category_id=p_product->>'category_id',price_cents=(p_product->>'price_cents')::integer,
      stock_demo=(p_product->>'stock_demo')::integer,is_active=(p_product->>'is_active')::boolean,
      catalog_status=p_product->>'catalog_status',brand=p_product->>'brand',manufacturer_model=p_product->>'manufacturer_model'
      where id=p_id returning id into result;
    if not found then raise no_data_found; end if;
  end if;
  delete from public.product_specifications where product_id=result;
  insert into public.product_specifications(product_id,position,label,value)
    select result, specs.ordinality-1, specs.item->>'label', specs.item->>'value'
    from jsonb_array_elements(p_specs) with ordinality as specs(item,ordinality);
  return result;
end $$;
revoke all on function public.save_commercial_product(uuid,jsonb,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.save_commercial_product(uuid,jsonb,jsonb) to authenticated;

-- Only the Function can call this bridge, with the identity returned by verified GoTrue Auth.
-- Lock membership and product for each short database transition; never hold locks across provider calls.
create function public.catalog_media_transition(p_actor uuid,p_product uuid,p_action text,p_args jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  item_id uuid := (p_args->>'id')::uuid;
  slot smallint;
  operation electroshop_private.product_media_operations%rowtype;
  previous public.product_media%rowtype;
  ids uuid[];
begin
  perform 1 from public.admin_users where user_id=p_actor for key share;
  if not found then raise insufficient_privilege; end if;
  perform 1 from public.products where id=p_product for update;
  if not found then raise no_data_found; end if;

  if p_action='list' then
    return jsonb_build_object(
      'media',coalesce((select jsonb_agg(to_jsonb(m) order by m.position) from public.product_media m where m.product_id=p_product),'[]'),
      'operations',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'kind',o.kind,'recoverable',o.kind='cleanup' or o.created_at <= now()-interval '2 minutes') order by o.created_at)
        from electroshop_private.product_media_operations o where o.product_id=p_product),'[]'));

  elsif p_action='reserve' then
    if exists(select 1 from public.product_media where id=item_id) or exists(select 1 from electroshop_private.retired_media_ids where id=item_id) then raise unique_violation; end if;
    if p_args->>'replaces' is not null then
      perform 1 from public.product_media where product_id=p_product and id=(p_args->>'replaces')::uuid;
      if not found then raise no_data_found; end if;
    elsif (select count(*) from public.product_media where product_id=p_product)>=6 then raise check_violation;
    end if;
    insert into electroshop_private.product_media_operations(id,product_id,public_id,cloud_name,kind,actor,replaces,alt_text)
      values(item_id,p_product,p_args->>'public_id',p_args->>'cloud_name','upload',p_actor,(p_args->>'replaces')::uuid,p_args->>'alt_text');
    return '{}'::jsonb;

  elsif p_action='attach' then
    select * into strict operation from electroshop_private.product_media_operations
      where product_id=p_product and id=item_id and kind='upload' and actor=p_actor and created_at > now()-interval '2 minutes';
    if operation.replaces is null then
      select min(n) into slot from generate_series(0,5) n where not exists (
        select 1 from public.product_media m where m.product_id=p_product and m.position=n);
      if slot is null then raise check_violation; end if;
    else
      delete from public.product_media where product_id=p_product and id=operation.replaces returning * into strict previous;
      slot:=previous.position;
      insert into electroshop_private.product_media_operations(id,product_id,public_id,cloud_name,kind,actor)
        values(previous.id,p_product,previous.public_id,previous.cloud_name,'cleanup',p_actor);
    end if;
    insert into public.product_media(id,product_id,position,cloud_name,public_id,asset_id,resource_type,version,format,width,height,bytes,alt_text)
      values(item_id,p_product,slot,operation.cloud_name,operation.public_id,p_args->>'asset_id','image',
        (p_args->>'version')::bigint,p_args->>'format',(p_args->>'width')::integer,(p_args->>'height')::integer,
        (p_args->>'bytes')::integer,operation.alt_text);
    delete from electroshop_private.product_media_operations where id=item_id;
    return '{}'::jsonb;

  elsif p_action='remove' then
    delete from public.product_media where product_id=p_product and id=item_id returning * into strict previous;
    insert into electroshop_private.product_media_operations(id,product_id,public_id,cloud_name,kind,actor)
      values(previous.id,p_product,previous.public_id,previous.cloud_name,'cleanup',p_actor);
    with ordered as (select id,row_number() over(order by position)-1 as new_position from public.product_media where product_id=p_product)
    update public.product_media m set position=ordered.new_position from ordered where m.id=ordered.id;
    return '{}'::jsonb;

  elsif p_action='recover' then
    select * into strict operation from electroshop_private.product_media_operations
      where product_id=p_product and id=item_id and (kind='cleanup' or created_at <= now()-interval '2 minutes');
    update electroshop_private.product_media_operations set kind='cleanup',replaces=null where id=item_id;
    return jsonb_build_object('public_id',operation.public_id,'cloud_name',operation.cloud_name);

  elsif p_action='cleaned' then
    insert into electroshop_private.retired_media_ids(id)
      select id from electroshop_private.product_media_operations where product_id=p_product and id=item_id and kind='cleanup'
      on conflict do nothing;
    delete from electroshop_private.product_media_operations where product_id=p_product and id=item_id and kind='cleanup';
    return '{}'::jsonb;

  elsif p_action='edit' then
    update public.product_media set alt_text=p_args->>'alt_text' where product_id=p_product and id=item_id;
    if not found then raise no_data_found; end if;
    return '{}'::jsonb;

  elsif p_action='order' then
    select array_agg(id::uuid order by ordinality) into ids from jsonb_array_elements_text(p_args->'ids') with ordinality o(id,ordinality);
    if coalesce(cardinality(ids),0)<>(select count(*) from public.product_media where product_id=p_product)
      or coalesce(cardinality(ids),0)<>(select count(*) from public.product_media where product_id=p_product and id=any(ids)) then raise check_violation; end if;
    update public.product_media set position=array_position(ids,id)-1 where product_id=p_product;
    return '{}'::jsonb;
  end if;
  raise check_violation;
end $$;
revoke all on function public.catalog_media_transition(uuid,uuid,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.catalog_media_transition(uuid,uuid,text,jsonb) to service_role;

-- Replace the original reference copy only. Preserve operator-edited descriptions.
update public.products p set description = v.commercial_copy
from (values
  ('ES-C001','Un conjunto ficticio de 20 resistencias para explorar divisores de voltaje en prácticas académicas.','Juego de 20 resistencias para armar divisores de voltaje.'),
  ('ES-C002','Indicadores de 5 mm para experimentar con señales luminosas. Especificaciones ilustrativas.','Paquete de indicadores violetas de 5 mm para señales luminosas.'),
  ('ES-C003','Selección demo de capacitores para estudiar filtrado y temporización en circuitos sencillos.','Selección de capacitores cerámicos para circuitos de filtrado y temporización.'),
  ('ES-C004','Diez pulsadores ficticios de montaje para ejercicios de entradas digitales.','Juego de diez pulsadores de montaje para entradas digitales.'),
  ('ES-D001','Placa ficticia para imaginar proyectos con entradas y salidas digitales. No representa un modelo comercial.','Placa de referencia para prototipos con entradas y salidas digitales.'),
  ('ES-D002','Base demo de 400 puntos para planear conexiones sin soldadura en el aula.','Base de 400 puntos para organizar conexiones sin soldadura.'),
  ('ES-D003','Juego ficticio de cables para distribuir conexiones en montajes de aprendizaje.','Juego de cables puente para distribuir conexiones en un prototipo.'),
  ('ES-D004','Módulo conceptual para explorar lecturas de iluminación y automatización educativa.','Módulo de referencia para proyectos de detección de luz.'),
  ('ES-H001','Instrumento ficticio para presentar mediciones básicas. No usar estos datos como guía de seguridad eléctrica.','Instrumento de referencia para mediciones básicas. Consulta la ficha del fabricante antes de usar un equipo real.'),
  ('ES-H002','Herramienta demo para ilustrar el equipamiento de una mesa de prototipado.','Pinza de corte fino para el banco de trabajo.'),
  ('ES-H003','Soporte conceptual de banco para organizar prácticas supervisadas de montaje.','Soporte de banco para mantener el área de soldadura organizada.'),
  ('ES-H004','Estuche ficticio de seis puntas para proyectos de electrónica educativa.','Estuche de seis puntas para trabajos de precisión en electrónica.'),
  ('ES-E001','Fuente conceptual para maquetas de laboratorio. Datos de demostración, sin certificación ni uso real.','Fuente de banco de referencia para prototipos.'),
  ('ES-E002','Soporte ficticio para dos pilas AA destinado a ejemplos de alimentación portátil.','Soporte para dos pilas AA en montajes de alimentación portátil.'),
  ('ES-E003','Módulo conceptual para estudiar regulación de tensión en proyectos de clase.','Módulo de referencia para proyectos de regulación de tensión.'),
  ('ES-E004','Cable demo de un metro para representar conexiones de alimentación de baja tensión.','Cable USB de un metro para conexiones de alimentación de baja tensión.')
) v(sku, original_copy, commercial_copy)
where p.sku=v.sku and p.description=v.original_copy;

-- Existing products keep the reference status, IDs, prices and quantities.
commit;
