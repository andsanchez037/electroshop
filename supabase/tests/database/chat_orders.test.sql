begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(17);

insert into public.products(id,sku,name,description,category_id,price_cents,is_active) values
 ('c3333333-3333-4333-8333-333333333331','QA-CHAT-A','Synthetic A','Synthetic','componentes',125,true),
 ('c3333333-3333-4333-8333-333333333332','QA-CHAT-B','Synthetic B','Synthetic','componentes',300,false);
create function pg_temp.k(i integer) returns uuid language sql as $$ select ('c5555555-5555-4555-8555-'||lpad(i::text,12,'0'))::uuid $$;
create function pg_temp.o(p jsonb default '{}') returns jsonb language sql as $$
  select '{"folio":"ES-ABC234","name":"Fixture","phone":"525555550123","method":"shipping","zip":"82000","city":"Mazatlán",
    "items":[{"sku":"QA-CHAT-A","quantity":2,"unit_cents":1,"name":"Falso"}]}'::jsonb||p
$$;
grant usage on schema electroshop_private to service_role;
grant select,update on electroshop_private.chat_orders to service_role;

select ok(not has_function_privilege(r,f,'execute'),r||' no ejecuta '||f)
  from unnest(array['anon','authenticated']) r,
    unnest(array['public.chat_order_register(uuid,jsonb)','public.chat_order_claim(uuid)','public.chat_order_notified(uuid)']) f;
select ok(not has_table_privilege('anon','electroshop_private.chat_orders','select') and
  not has_table_privilege('authenticated','electroshop_private.chat_orders','select'),'Los contactos son privados');

set local role service_role;
select is(public.chat_order_register(pg_temp.k(1),pg_temp.o()),false,'Registra un pedido sin aviso');
select is(public.chat_order_register(pg_temp.k(1),pg_temp.o()),false,'La repetición no duplica');
select is((select subtotal_cents::text||':'||(items#>>'{0,name}')||':'||count(*) over() from electroshop_private.chat_orders),
  '250:Synthetic A:1','Precio y nombre salen del catálogo');
select throws_ok($$select public.chat_order_register(pg_temp.k(2),pg_temp.o('{"items":[{"sku":"QA-CHAT-B","quantity":1}]}'))$$,'P0003',null,'Rechaza un producto inactivo');
select throws_ok($$select public.chat_order_register(pg_temp.k(2),pg_temp.o('{"items":[{"sku":"QA-CHAT-A","quantity":0}]}'))$$,'23514',null,'Rechaza cantidad inválida');
select throws_ok($$select public.chat_order_register(pg_temp.k(2),pg_temp.o('{"phone":"123"}'))$$,'23514',null,'Rechaza teléfono inválido');
select is(jsonb_array_length(public.chat_order_claim(pg_temp.k(1))),1,'Reclama el aviso');
select is(public.chat_order_claim(pg_temp.k(1)),'[]'::jsonb,'No reclama dos veces');
update electroshop_private.chat_orders set claimed_at=clock_timestamp()-interval '2 minutes';
select public.chat_order_register(pg_temp.k(3),pg_temp.o()) as registered \gset
select is(public.chat_order_claim(pg_temp.k(3))#>>'{0,id}',pg_temp.k(3)::text,'Recupera avisos fallidos después del pedido actual');
select public.chat_order_notified(pg_temp.k(1)) as noted \gset
select is(public.chat_order_register(pg_temp.k(1),pg_temp.o()),true,'Informa un aviso entregado');
reset role;
select * from finish();
rollback;
