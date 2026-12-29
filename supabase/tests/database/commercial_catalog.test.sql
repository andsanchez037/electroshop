-- CP-008: fixtures descartables en una transacción local.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(27);
insert into auth.users(id,aud,role) values ('a1111111-1111-4111-8111-111111111111','authenticated','authenticated'),('a2222222-2222-4222-8222-222222222222','authenticated','authenticated');
insert into public.admin_users(user_id) values ('a1111111-1111-4111-8111-111111111111');
insert into public.products(id,sku,name,description,category_id,price_cents,is_active) values
 ('a3333333-3333-4333-8333-333333333333','QA-CP8-VISIBLE','Referencia','Fixture local','componentes',100,true),
 ('a4444444-4444-4444-8444-444444444444','QA-CP8-HIDDEN','Oculto','Fixture local','componentes',100,false);
insert into public.product_specifications values ('a3333333-3333-4333-8333-333333333333',0,'Medida','10'),('a4444444-4444-4444-8444-444444444444',0,'Medida','20');
select is((select count(*) from public.products where sku like 'ES-%' and catalog_status='reference'),420::bigint,'El seed existente contiene las 80 referencias');
select ok((select relrowsecurity from pg_class where oid='public.product_media'::regclass),'RLS activo en fotos');
select ok((select relrowsecurity from pg_class where oid='public.product_specifications'::regclass),'RLS activo en especificaciones');
select ok((select relrowsecurity from pg_class where oid='electroshop_private.product_media_operations'::regclass),'RLS activo en operaciones');
select throws_ok($$insert into public.product_specifications values ('a3333333-3333-4333-8333-333333333333',1,' medida ','duplicada')$$,'23505',null::text,'Nombre único normalizado');
select throws_ok($$insert into public.product_specifications values ('a2222222-2222-4222-8222-222222222222',1,'Medida','sin producto')$$,'23503',null::text,'Especificación requiere producto');
set local role service_role;
select throws_ok($$select public.catalog_media_transition('a2222222-2222-4222-8222-222222222222','a3333333-3333-4333-8333-333333333333','list','{}')$$,'42501',null::text,'El puente también valida membresía');
select lives_ok($$select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','reserve','{"id":"a5555555-5555-4555-8555-555555555555","public_id":"electroshop/development/a3333333-3333-4333-8333-333333333333/a5555555-5555-4555-8555-555555555555","cloud_name":"fixture","alt_text":"Vista sintética"}')$$,'Administración reserva una carga');
select throws_ok($$select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','reserve','{"id":"a5555555-5555-4555-8555-555555555555","public_id":"electroshop/development/a3333333-3333-4333-8333-333333333333/a5555555-5555-4555-8555-555555555555","cloud_name":"fixture","alt_text":"Vista sintética"}')$$,'23505',null::text,'La misma operación no se repite');
select throws_ok($$select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a4444444-4444-4444-8444-444444444444','attach','{"id":"a5555555-5555-4555-8555-555555555555","asset_id":"fixture_asset_a1","version":1,"format":"png","width":20,"height":20,"bytes":24}')$$,'P0002',null::text,'Una carga no se asocia a otro producto');
select lives_ok($$select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','attach','{"id":"a5555555-5555-4555-8555-555555555555","asset_id":"fixture_asset_a1","version":1,"format":"png","width":20,"height":20,"bytes":24}')$$,'Asociación verificada');
select lives_ok($$select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','reserve','{"id":"a6666666-6666-4666-8666-666666666666","public_id":"electroshop/development/a3333333-3333-4333-8333-333333333333/a6666666-6666-4666-8666-666666666666","cloud_name":"fixture","alt_text":"Vista sintética","replaces":"a5555555-5555-4555-8555-555555555555"}')$$,'Reserva de reemplazo');
select lives_ok($$select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','attach','{"id":"a6666666-6666-4666-8666-666666666666","asset_id":"fixture_asset_a2","version":1,"format":"png","width":20,"height":20,"bytes":24}')$$,'El reemplazo conserva el lugar');
select is((select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','list','{}')) #>> '{media,0,id}','a6666666-6666-4666-8666-666666666666','Foto nueva en portada');
select is((select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','list','{}')) #>> '{operations,0,kind}','cleanup','Foto anterior en recuperación');
select throws_ok($$select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','order','{"ids":["a5555555-5555-4555-8555-555555555555"]}')$$,'23514',null::text,'Orden de otra galería rechazado');
select lives_ok($$select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','order','{"ids":["a6666666-6666-4666-8666-666666666666"]}')$$,'Orden vinculado al producto');
reset role;

set local role anon;
select is((select count(*) from public.product_media where product_id='a3333333-3333-4333-8333-333333333333'),1::bigint,'Anon ve medios de producto visible');
select is((select count(*) from public.product_specifications where product_id='a4444444-4444-4444-8444-444444444444'),0::bigint,'Anon no ve especificaciones ocultas');
reset role;
update public.products set is_active=false where id='a3333333-3333-4333-8333-333333333333';
set local role anon;
select is((select count(*) from public.product_media where product_id='a3333333-3333-4333-8333-333333333333'),0::bigint,'Anon no ve medios de producto oculto');
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a2222222-2222-4222-8222-222222222222","role":"authenticated","user_metadata":{"role":"admin"}}',true);
select throws_ok($$insert into public.product_specifications values ('a3333333-3333-4333-8333-333333333333',3,'Material','Otro')$$,'42501',null::text,'No admin sin escritura de especificación');
select throws_ok($$delete from public.product_media$$,'42501',null::text,'Cliente sin borrado directo de medios');
select throws_ok($$select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','list','{}')$$,'42501',null::text,'El puente no admite identidad desde el cliente');
select set_config('request.jwt.claims','{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
select lives_ok($$insert into public.product_specifications values ('a3333333-3333-4333-8333-333333333333',1,'Color','Gris')$$,'Admin guarda especificaciones');
select lives_ok($$update public.product_specifications set value='Negro' where product_id='a3333333-3333-4333-8333-333333333333' and position=1$$,'Admin edita especificaciones');
select throws_ok($$delete from public.products where id='a3333333-3333-4333-8333-333333333333'$$,'23503',null::text,'Fotos y operaciones impiden perder su asociación al borrar producto');
reset role;
delete from public.admin_users where user_id='a1111111-1111-4111-8111-111111111111';
set local role service_role;
select throws_ok($$select public.catalog_media_transition('a1111111-1111-4111-8111-111111111111','a3333333-3333-4333-8333-333333333333','recover','{"id":"a5555555-5555-4555-8555-555555555555"}')$$,'42501',null::text,'Revocación efectiva durante la recuperación');
reset role;
select * from finish();
rollback;
