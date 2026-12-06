begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(28);

insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status) values
 ('d3333333-3333-4333-8333-333333333333','QA-CP10-SKU','Synthetic fixture','Synthetic','componentes',125,true,'verified');
insert into electroshop_private.inventory(product_id,physical) values('d3333333-3333-4333-8333-333333333333',5);

create function pg_temp.token(i integer) returns text language sql as $$ select lpad(i::text,64,'0') $$;
create function pg_temp.start(i integer, price integer default 200, mode text default 'local')
returns jsonb language sql as $$
  select public.checkout_pro_attempt('claim',pg_temp.token(i),('d5555555-5555-4555-8555-'||lpad(i::text,12,'0'))::uuid,
    '{"method":"manual","name":"Synthetic Fixture","email":"buyer@example.invalid","phone":"5550001234",
      "items":[{"sku":"QA-CP10-SKU","quantity":1}],"address":{"postal_code":"01000","state":"Fixture",
      "municipality":"Fixture","neighborhood":"Fixture","street":"Fixture","exterior":"12"}}',
    '{"pickup":true,"delivery_cents":75,"reservation_minutes":20}',price,
    case when mode='local' then 'mock' else 'mercadopago' end,mode,null,null);
$$;
create function pg_temp.attempt(i integer, action text, preference text default null)
returns jsonb language sql as $$
  select public.checkout_pro_attempt(action,pg_temp.token(i),null,null,null,null,'mock','local',preference,
    case when preference is not null then 'http://127.0.0.1/pedido/' end);
$$;
create function pg_temp.status(i integer) returns jsonb language sql as $$
  select public.commercial_guest('get',pg_temp.token(i),null,null,null);
$$;
create function pg_temp.event(i integer, payment text, event text, status text, cents integer default 200,
  refund integer default 0, currency text default 'MXN', delta integer default 0)
returns text language sql as $$
  select public.checkout_pro_observe('local','mock',event,payment,pg_temp.status(i)->>'reference',status,cents,refund,currency,now()+delta*interval '1 second');
$$;

set local role anon;
select throws_ok($$select pg_temp.start(1)$$,'42501',null::text,'Anonymous cannot claim payment directly');
reset role;
set local role service_role;
select is(public.commercial_availability(array['QA-CP10-SKU','ES-D001'])->>'QA-CP10-SKU','5','Public availability projection uses physical inventory');
select ok(not (public.commercial_availability(array['ES-D001']) ? 'ES-D001'),'Reference fixture absent from commercial stock');
select throws_ok($$select pg_temp.start(1,125)$$,'P0101',null::text,'Customer cannot underpay shipping');
select throws_ok($$select pg_temp.status(1)$$,'P0002',null::text,'Amount mismatch rolls back the new order');
select is(pg_temp.start(1)->>'create','true','One request may create provider preference');
select is(pg_temp.start(1)->>'create','false','Replay cannot create another provider preference');
select is(pg_temp.attempt(1,'review')->>'state','review','Ambiguous provider response persists a review state');
select is(pg_temp.attempt(1,'claim')->>'create','false','Review triggers recovery only');
select is(pg_temp.attempt(1,'ready','fixture-pref-one')->>'preference_id','fixture-pref-one','Recovered preference stored durably');
select is(pg_temp.attempt(1,'claim')->>'checkout_url','http://127.0.0.1/pedido/','Checkout can resume its durable preference');
select throws_ok($$select pg_temp.attempt(1,'ready','unexpected-second')$$,'23505',null::text,'Conflicting provider preference refused');
select is(pg_temp.status(1)->>'payment','pending','Creating a payment preference does not confirm payment');
select throws_ok($$select pg_temp.event(1,'p1','wrong-money','approved',199)$$,'23514',null::text,'Exact ledger amount required');
select throws_ok($$select pg_temp.event(1,'p1','wrong-currency','approved',200,0,'USD')$$,'23514',null::text,'MXN required');
select throws_ok($$select public.checkout_pro_observe('live','mock','wrong-environment','p1',pg_temp.status(1)->>'reference','approved',200,0,'MXN',now())$$,'P0002',null::text,'Wrong mode cannot affect an order');
select is(pg_temp.event(1,'p1','pending','pending'),'recorded','Pending verified');
select throws_ok($$select pg_temp.attempt(1,'claim')$$,'P0003',null::text,'Unsettled provider payment prevents another redirect');
select is(pg_temp.event(1,'p1','approved','approved',200,0,'MXN',1),'recorded','Approved verified');
select is(pg_temp.event(1,'p1','approved','approved'),'duplicate','Same event is idempotent');
select is(pg_temp.event(1,'p1','stale','pending'),'stale','Old pending cannot undo approval');
select is(pg_temp.event(1,'p2','duplicate-positive','approved',200,0,'MXN',2),'recorded','Different approved payment stored for review');
select is(pg_temp.status(1)->>'fulfillment','manual_review','Conflicting positive events require action');
select is(pg_temp.event(1,'p1','partial','partially_refunded',200,50,'MXN',4),'recorded','Partial refund preserved');
select is(pg_temp.status(1)->>'payment','partially_refunded','Customer sees partial refund');
select is(pg_temp.event(1,'p1','chargeback','charged_back',200,50,'MXN',6),'recorded','Chargeback preserved');
select is(pg_temp.status(1)->>'payment','charged_back','Customer sees chargeback');
select is((select pg_temp.event(2,'p3','reject','rejected') from (select pg_temp.start(2)->>'state' as state offset 0) placed where state='creating'),'recorded','Rejected payment is recorded and releases reservation');
reset role;
select * from finish();
rollback;
