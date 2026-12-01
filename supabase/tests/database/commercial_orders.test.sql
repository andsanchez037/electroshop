begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(37);

insert into auth.users(id,aud,role) values
 ('b1111111-1111-4111-8111-111111111111','authenticated','authenticated'),
 ('b2222222-2222-4222-8222-222222222222','authenticated','authenticated');
insert into public.admin_users(user_id) values ('b1111111-1111-4111-8111-111111111111');
insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status) values
 ('b3333333-3333-4333-8333-333333333333','QA-CP9-SKU','Verified fixture','Synthetic','componentes',125,true,'verified'),
 ('b4444444-4444-4444-8444-444444444444','QA-CP9-REF','Reference fixture','Synthetic','componentes',125,true,'reference');

create function pg_temp.guest(action text, quantity integer default 2, sku text default 'QA-CP9-SKU',
 key uuid default 'b5555555-5555-4555-8555-555555555555',token text default repeat('a',64),method text default 'pickup')
returns jsonb language sql as $$
  select public.commercial_guest(action,token,key,
    jsonb_build_object('method',method,'name','Synthetic Fixture','email','buyer@example.invalid',
      'total_cents',1,'delivery_cents',1,'items',jsonb_build_array(jsonb_build_object('sku',sku,'quantity',quantity,'unit_cents',1))),
    '{"pickup":true,"delivery_cents":7500,"reservation_minutes":20}');
$$;
create function pg_temp.adjust(actor uuid,product uuid,delta integer)
returns jsonb language sql as $$
  select public.commercial_inventory_adjust(actor,product,delta,1,'Synthetic fixture','b6666666-6666-4666-8666-666666666666')
$$;
create function pg_temp.observe(reference text, event text, id text, status text, cents integer default 250,
 current_time_offset interval default '0 seconds',refund integer default 0)
returns text language sql as $$
  select public.commercial_payment_event('mock',event,id,reference,status,cents,refund,'MXN',now()+current_time_offset)
$$;
select is((select count(*) from pg_class where relnamespace='electroshop_private'::regnamespace
 and relname in ('orders','inventory','order_contacts','order_addresses','order_items','reservations','inventory_movements',
 'payment_attempts','payments','payment_events','commercial_audit','commercial_rate') and relrowsecurity),12::bigint,'All commercial tables have RLS');
set local role anon;
select throws_ok($$select * from electroshop_private.orders$$,'42501',null::text,'Anonymous cannot read orders');
select throws_ok($$select pg_temp.guest('get')$$,'42501',null::text,'Anonymous cannot execute the service endpoint');
reset role;
set local role authenticated;
select throws_ok($$select * from electroshop_private.order_contacts$$,'42501',null::text,'Authenticated cannot read contacts');
select throws_ok($$select * from electroshop_private.inventory_movements$$,'42501',null::text,'Authenticated cannot read movements');
reset role;
set local role service_role;
select throws_ok($$select pg_temp.adjust('b2222222-2222-4222-8222-222222222222','b3333333-3333-4333-8333-333333333333',2)$$,'42501',null::text,'Membership checked inside stock transaction');
select throws_ok($$select pg_temp.adjust('b1111111-1111-4111-8111-111111111111','b4444444-4444-4444-8444-444444444444',2)$$,'P0002',null::text,'Reference stock cannot be converted');
select is(pg_temp.adjust('b1111111-1111-4111-8111-111111111111','b3333333-3333-4333-8333-333333333333',2)->>'physical','2','Administrator restocks');
select is(pg_temp.adjust('b1111111-1111-4111-8111-111111111111','b3333333-3333-4333-8333-333333333333',2)->>'physical','2','Adjustment retry is idempotent');
select throws_ok($$select pg_temp.guest('quote',0)$$,'23514',null::text,'Invalid quantity');
select throws_ok($$select pg_temp.guest('quote',1,'QA-CP9-REF')$$,'P0003',null::text,'Reference excluded');
select is(pg_temp.guest('quote',2,'QA-CP9-SKU',null,null,'manual')->>'total_cents','7750','Authoritative unit price and manual charge');
select ok(not (pg_temp.guest('quote')->'items'->0 ? 'product_id'),'Quote redacts internal identifier');
select is(pg_temp.guest('create')->>'subtotal_cents','250','Order uses server price');
select is(pg_temp.guest('create')->>'reference',pg_temp.guest('get')->>'reference','Retry returns the same order');
select throws_ok($$select pg_temp.guest('create',1)$$,'23505',null::text,'Idempotency key cannot change basket');
select throws_ok($$select pg_temp.guest('quote',1)$$,'P0003',null::text,'All stock is reserved');
select throws_ok($$select pg_temp.guest('get',2,'QA-CP9-SKU',null,repeat('b',64))$$,'P0002',null::text,'Different token cannot read order');
select throws_ok($$select pg_temp.guest('get',2,'QA-CP9-SKU',null,'guess')$$,'42501',null::text,'Malformed token rejected');
select ok(not (pg_temp.guest('get') ?| array['email','name','address','id','tracking_hash','payment_winner']),'Tracking excludes PII and internal fields');
select throws_ok($$select pg_temp.observe(pg_temp.guest('get')->>'reference','wrong','p1','approved',10)$$,'23514',null::text,'Incorrect payment amount rejected');
reset role;
update public.products set price_cents=900 where sku='QA-CP9-SKU';
update electroshop_private.orders set expires_at=now()-interval '1 minute' where tracking_hash=sha256(convert_to(repeat('a',64),'UTF8'));
set local role service_role;
select is(pg_temp.guest('get')->>'total_cents','250','Historical items keep price snapshots');
select is(public.commercial_expire(10),1,'Expiry releases the abandoned checkout');
select is(public.commercial_expire(10),0,'Expiry can run again');
select is(pg_temp.observe(pg_temp.guest('get')->>'reference','late1','p1','approved'),'recorded','Late payment recorded');
select is(pg_temp.guest('get')->>'fulfillment','manual_review','Late payment goes to manual review');
select is(pg_temp.observe(pg_temp.guest('get')->>'reference','late1','p1','approved'),'duplicate','Provider retry deduplicated');
select is(pg_temp.observe(pg_temp.guest('get')->>'reference','late2','p1','pending',250,interval '-1 second'),'stale','Old pending cannot reverse approval');
reset role;
select is((select physical from electroshop_private.inventory where product_id='b3333333-3333-4333-8333-333333333333'),2,'Late approval leaves physical inventory intact');
select is((select reserved from electroshop_private.inventory where product_id='b3333333-3333-4333-8333-333333333333'),0,'Late approval leaves reservation released');
select throws_ok($$update electroshop_private.inventory set reserved=3 where product_id='b3333333-3333-4333-8333-333333333333'$$,'23514',null::text,'Reserved cannot exceed physical');
set local role service_role;
select is(pg_temp.guest('create',1,'QA-CP9-SKU','b7777777-7777-4777-8777-777777777777',repeat('c',64))->>'fulfillment','awaiting_payment','New unpaid order cannot be ready');
select is(pg_temp.observe(pg_temp.guest('get',1,'QA-CP9-SKU',null,repeat('c',64))->>'reference','ok1','p2','approved',900),'recorded','Timely approval recorded');
select is(pg_temp.guest('get',1,'QA-CP9-SKU',null,repeat('c',64))->>'fulfillment','ready','Timely approval makes the order ready');
select is(pg_temp.observe(pg_temp.guest('get',1,'QA-CP9-SKU',null,repeat('c',64))->>'reference','ok2','p2','approved',900),'recorded','New notification for a known payment is safe');
reset role;
select is((select physical from electroshop_private.inventory where product_id='b3333333-3333-4333-8333-333333333333'),1,'Successful payment only allocates once');
delete from public.admin_users where user_id='b1111111-1111-4111-8111-111111111111';
set local role service_role;
select throws_ok($$select pg_temp.adjust('b1111111-1111-4111-8111-111111111111','b3333333-3333-4333-8333-333333333333',2)$$,'42501',null::text,'Revocation takes effect before replay');
reset role;
select * from finish();
rollback;
