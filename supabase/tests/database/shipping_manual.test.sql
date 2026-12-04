begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(101);

insert into auth.users(id,aud,role) values ('f1111111-1111-4111-8111-111111111111','authenticated','authenticated');
insert into public.admin_users(user_id) values ('f1111111-1111-4111-8111-111111111111');
insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status) values
 ('f3333333-3333-4333-8333-333333333333','QA-CP12-SKU','Synthetic fixture','Synthetic','componentes',125,true,'verified');
insert into electroshop_private.inventory(product_id,physical) values ('f3333333-3333-4333-8333-333333333333',8);

create function pg_temp.admin_id() returns uuid language sql as $$ select 'f1111111-1111-4111-8111-111111111111'::uuid $$;
create function pg_temp.token(i integer) returns text language sql as $$ select lpad(i::text,64,'d') $$;
create function pg_temp.op(i integer) returns uuid language sql as $$ select ('f5555555-5555-4555-8555-'||lpad(i::text,12,'0'))::uuid $$;
create function pg_temp.snapshot(i integer) returns jsonb language sql as $$
  select public.commercial_guest('get',pg_temp.token(i),null,null,null)
$$;
create function pg_temp.place(i integer, pickup boolean default false) returns text language plpgsql as $$
declare method text:=case when pickup then 'pickup' else 'manual' end;
  input jsonb:=jsonb_build_object('method',method,'name','Comprador sintético','email','buyer@example.invalid','phone','5555550123',
    'items','[{"sku":"QA-CP12-SKU","quantity":1}]'::jsonb,
    'address','{"postal_code":"82000","state":"Sinaloa","municipality":"Mazatlán","neighborhood":"Centro","street":"Prueba","exterior":"1"}'::jsonb);
begin
  perform public.checkout_pro_attempt('claim',pg_temp.token(i),pg_temp.op(i),input,
    '{"pickup":true,"delivery_cents":25,"reservation_minutes":20}',125+case when pickup then 0 else 25 end,'mock','local',null,null);
  return public.checkout_pro_attempt('ready',pg_temp.token(i),null,null,null,null,'mock','local','qa12-pref-'||i,
    'http://127.0.0.1/pedido/')#>>'{order,reference}';
end $$;
create function pg_temp.observe(i integer, event text, status text, refund integer default 0, amount integer default 150)
returns text language sql as $$
  select public.checkout_pro_verified_observation('local','mock',event,(900+i)::text,
    pg_temp.snapshot(i)->>'reference',pg_temp.snapshot(i)->>'reference','qa12-pref-'||i,(500+i)::text,
    status,amount,refund,'MXN',clock_timestamp(),null)
$$;
create function pg_temp.prepare(i integer) returns text language plpgsql as $$
declare ref text:=pg_temp.snapshot(i)->>'reference';
begin
  perform public.commercial_admin_mutate(pg_temp.admin_id(),'prepare',ref,pg_temp.op(100+i),null,null);
  return public.commercial_admin_mutate(pg_temp.admin_id(),'ready_dispatch',ref,pg_temp.op(200+i),null,null)->>'fulfillment';
end $$;
create function pg_temp.shipping(i integer, operation text, operation_id integer, payload jsonb default '{}') returns jsonb language sql as $$
  select public.commercial_shipping_manual(pg_temp.admin_id(),pg_temp.snapshot(i)->>'reference',operation,pg_temp.op(operation_id),payload)
$$;
create function pg_temp.carrier_quote(i integer, expired boolean default false) returns jsonb language sql as $$
  select jsonb_build_object('id',pg_temp.op(800+i),'origin_hash',repeat('a',64),'environment','local','provider','mock','carrier','mock','name','Simulado',
    'service','Estándar','cents',25,'days',3,'profile','{"weight":0.1,"length":10,"width":9,"height":8}'::jsonb,
    'expires',extract(epoch from clock_timestamp())::bigint+case when expired then -120 else 600 end,
    'provider_expires',extract(epoch from clock_timestamp())::bigint+3600)
$$;
create function pg_temp.place_carrier(i integer, rate integer, price integer default 150, expired boolean default false) returns text language plpgsql as $$
declare quote jsonb:=pg_temp.carrier_quote(rate,expired);
begin
  perform public.checkout_shipping_claim(pg_temp.token(i),pg_temp.op(i),jsonb_build_object('method','manual','shipping_rate',quote->>'id',
    'name','Comprador sintético','email','buyer@example.invalid','phone','5555550123',
    'items','[{"sku":"QA-CP12-SKU","quantity":1}]'::jsonb,
    'address','{"postal_code":"82000","state":"Sinaloa","municipality":"Mazatlán","neighborhood":"Centro","street":"Prueba","exterior":"1"}'::jsonb),
    '{"reservation_minutes":20}',price,'mock','local',quote);
  return public.checkout_pro_attempt('ready',pg_temp.token(i),null,null,null,null,'mock','local','qa12-pref-'||i,
    'http://127.0.0.1/pedido/')#>>'{order,reference}';
end $$;
create function pg_temp.carrier(i integer, action text, operation uuid, data jsonb default '{}') returns jsonb language sql as $$
  select public.commercial_shipping_provider(pg_temp.admin_id(),pg_temp.snapshot(i)->>'reference',action,operation,
    case when action='claim' then data||jsonb_build_object('origin_hash',repeat('a',64)) else data end)
$$;
create function pg_temp.evidence(i integer, event text default 'delivered', minutes integer default 0) returns jsonb language sql as $$
  select jsonb_build_object('id',pg_temp.op(900+i),'rate',pg_temp.op(800+i),'tracking','CP12-PROVIDER-'||i,'label_available',true,
    'status',event,'observed',clock_timestamp()+make_interval(mins=>minutes))
$$;

set local role anon;
select throws_ok($$select * from electroshop_private.shipments$$,'42501',null::text,'Anonymous cannot read shipment rows');
reset role;
set local role authenticated;
select throws_ok($$select public.commercial_shipping_manual(pg_temp.admin_id(),'ES-AAAAAAAAAAAAAAAA','read',null,'{}')$$,'42501',null::text,'Authenticated role cannot invoke privileged RPC');
reset role;
set local role service_role;
select ok(pg_temp.place(1) ~ '^ES-','Order placed with manual delivery');
select throws_ok($$select pg_temp.shipping(1,'register',301)$$,'P0102',null::text,'Unpaid order cannot register shipment');
select is(pg_temp.observe(1,'qa12-approved','approved'),'recorded','Verified payment recorded');
select throws_ok($$select pg_temp.shipping(1,'register',301)$$,'23514',null::text,'Preparation cannot be skipped');
select is(pg_temp.prepare(1),'ready_for_dispatch','Preparation transitions remain compatible');
select is(pg_temp.shipping(1,'register',301,'{"carrier":"Transportista","tracking_number":"QA-TRACK-1","weight_g":100,"length_cm":10,"width_cm":9,"height_cm":8}')->>'status','ready','Manual shipment registered');
select is(pg_temp.shipping(1,'register',301,'{"carrier":"Transportista","tracking_number":"QA-TRACK-1","weight_g":100,"length_cm":10,"width_cm":9,"height_cm":8}')->>'status','ready','Registration replay is idempotent');
select throws_ok($$select pg_temp.shipping(1,'register',302)$$,'23514',null::text,'Second shipment rejected');
select throws_ok($$select pg_temp.shipping(1,'deliver',302)$$,'23514',null::text,'Delivery before dispatch rejected');
select is(pg_temp.observe(1,'qa12-exception','approved',0,149),'exception','New amount exception after preparing is recorded');
select throws_ok($$select pg_temp.shipping(1,'dispatch',302)$$,'P0102',null::text,'New exception holds dispatch');
select is(pg_temp.observe(1,'qa12-reconciled','approved'),'recorded','Canonical re-verification resolves the exception');
select is(pg_temp.shipping(1,'dispatch',302)->>'status','dispatched','Dispatch succeeds after reconciliation');
select is(pg_temp.shipping(1,'deliver',303)->>'status','delivered','Delivery is observable');
select is(pg_temp.snapshot(1)#>>'{shipping,tracking_number}','QA-TRACK-1','Private tracking returns only the associated guide');
select ok(not ((pg_temp.snapshot(1)->'shipping') ?| array['weight_g','order_id','label_url','address','note']), 'Tracking projection omits operational fields');
select ok(pg_temp.place(2,true) ~ '^ES-' and pg_temp.observe(2,'qa12-pickup','approved',0,125)='recorded','Pickup order has verified payment');
select is(pg_temp.prepare(2),'ready_for_dispatch','Pickup is ready');
select is(pg_temp.shipping(2,'pickup',304)->>'status','picked_up','Pickup completion succeeds');
select throws_ok($$select pg_temp.place_carrier(3,3,149)$$,'P0101',null::text,'Conflicting checkout amount rejected');
select throws_ok($$select pg_temp.place_carrier(3,3,150,true)$$,'P0101',null::text,'Expired shipping quote rejected');
select ok(pg_temp.place_carrier(3,3) ~ '^ES-','Carrier checkout reserves inventory');
select throws_ok($$select pg_temp.place_carrier(4,3)$$,'23505',null::text,'Rate cannot be reused for a second order');
select is(pg_temp.snapshot(3)->>'delivery_cents','25','Order preserves authoritative quoted shipping price');
select is(pg_temp.snapshot(3)->>'shipping_service','Estándar','Private tracking preserves selected service');
select throws_ok($$select pg_temp.carrier(3,'claim',pg_temp.op(401))$$,'P0102',null::text,'Unpaid order cannot buy a label');
select is(pg_temp.observe(3,'qa12-carrier-approved','approved'),'recorded','Carrier order paid');
select is(pg_temp.prepare(3),'ready_for_dispatch','Carrier order prepared');
select throws_ok($$select public.commercial_shipping_provider(pg_temp.admin_id(),pg_temp.snapshot(3)->>'reference','claim',pg_temp.op(400),
  jsonb_build_object('origin_hash',repeat('b',64)))$$,'P0101',null::text,'Changed sender cannot create a shipment');
select is(pg_temp.snapshot(3)->>'total_cents','150','Changed sender cannot alter the paid total');
select throws_ok($$select pg_temp.shipping(3,'register',403)$$,'P0003',null::text,'Manual path cannot bypass carrier attempt');
select is(pg_temp.carrier(3,'claim',pg_temp.op(401))->>'send','true','Only first claim authorizes provider request');
select is(pg_temp.carrier(3,'claim',pg_temp.op(402))->>'send','false','Duplicate claim cannot authorize second purchase');
select is(pg_temp.carrier(3,'failed',pg_temp.op(401))->>'status','review','Ambiguous attempt remains durable');
select is(pg_temp.observe(3,'qa12-carrier-exception','approved',0,149),'exception','Payment exception may arrive during the external call');
select is(pg_temp.carrier(3,'complete',pg_temp.op(401),pg_temp.evidence(3))->>'status','financial_hold','Provider evidence retained under financial hold');
select throws_ok($$select pg_temp.carrier(3,'label',null)$$,'P0102',null::text,'Provider label blocked by newly discovered exception');
select is(pg_temp.observe(3,'qa12-carrier-reverified','approved'),'recorded','Authoritative provider recheck clears open exception');
select is(pg_temp.carrier(3,'complete',null,pg_temp.evidence(3))->>'status','recorded','Operator reconciliation associates canonical shipment without repeating purchase');
select is(pg_temp.shipping(3,'dispatch',404)->>'status','dispatched','Authorized physical dispatch uses existing allocation');
select is(pg_temp.carrier(3,'refresh',null,pg_temp.evidence(3,'in_transit'))->>'status','in_transit','Canonical tracking can advance a dispatched shipment');
select is(pg_temp.carrier(3,'refresh',null,pg_temp.evidence(3,'delivered',-1))->>'status','in_transit','Older provider events cannot promote the shipment');
select is(pg_temp.carrier(3,'refresh',null,pg_temp.evidence(3))->>'status','delivered','Canonical tracking can confirm delivery');
select is(public.commercial_shipping_list(pg_temp.admin_id(),'CP12-PROVIDER-3','delivered',0)#>>'{0,reference}',
  pg_temp.snapshot(3)->>'reference','Shipment search filters by guide and status');
select ok(pg_temp.place(4) ~ '^ES-' and pg_temp.observe(4,'qa12-reversal-approved','approved')='recorded','Additional order approved');
select is(pg_temp.prepare(4),'ready_for_dispatch','Additional order prepared before reversal');
select is(pg_temp.observe(4,'qa12-reversal','charged_back'),'recorded','Verified reversal changes the payment independently');
select throws_ok($$select pg_temp.shipping(4,'register',405)$$,'P0102',null::text,'Chargeback blocks registration for a previously prepared order');
select ok(pg_temp.place(5,true) ~ '^ES-' and pg_temp.observe(5,'qa12-allocation-approved','approved',0,125)='recorded','Fixture pickup approved');
select is(pg_temp.prepare(5),'ready_for_dispatch','Fixture pickup prepared');
reset role;
update electroshop_private.reservations set status='released' where order_id=(select id from electroshop_private.orders where reference=pg_temp.snapshot(5)->>'reference');
set local role service_role;
select throws_ok($$select pg_temp.shipping(5,'pickup',406)$$,'P0003',null::text,'Inconsistent allocated inventory blocks pickup');
reset role;
select is((select physical from electroshop_private.inventory where product_id='f3333333-3333-4333-8333-333333333333'),3,'Fulfillment does not deduct inventory again');
select throws_ok($$select pg_temp.carrier(3,'release',null)$$,'23514',null::text,'Recorded creation cannot be released');
select ok(pg_temp.place_carrier(6,6) ~ '^ES-' and pg_temp.observe(6,'qa-release-approved','approved')='recorded','Recovery fixture paid');
select is(pg_temp.prepare(6),'ready_for_dispatch','Recovery fixture prepared');
select is(pg_temp.carrier(6,'claim',pg_temp.op(601))->>'send','true','Recovery fixture has one original attempt');
select throws_ok($$select pg_temp.carrier(6,'release',null)$$,'23514',null::text,'Requested outcome cannot be assumed absent');
select is(pg_temp.carrier(6,'failed',pg_temp.op(601),'{"rejection":"not_submitted"}')->>'status','rejected','Confirmed rejection is distinct');
select throws_ok($$select pg_temp.carrier(6,'release',pg_temp.op(609))$$,'23514',null::text,'A stale action cannot archive a different attempt');
select is(pg_temp.carrier(6,'release',pg_temp.op(601))->>'status','released','Confirmed rejection can be archived');
select is((select attempt->>'rejection' from electroshop_private.shipping_attempt_archive where operation=pg_temp.op(601)),
  'not_submitted','Archive retains original attempt and evidence');
select throws_ok($$select pg_temp.carrier(6,'claim',pg_temp.op(602))$$,'23514',null::text,'Held quote must be replaced');
select throws_ok($$select pg_temp.carrier(6,'select_rate',pg_temp.op(602),pg_temp.carrier_quote(6))$$,'23505',null::text,'Archived rate cannot be selected');
select is(pg_temp.carrier(6,'select_rate',pg_temp.op(602),pg_temp.carrier_quote(9))->>'status','selected','Verified new rate can be selected');
select is(pg_temp.carrier(6,'claim',pg_temp.op(603))->>'send','true','Only a fresh attempt can contact the provider');
select throws_ok($$select pg_temp.carrier(6,'complete',pg_temp.op(601),pg_temp.evidence(6))$$,'23505',null::text,'An archived operation cannot record late evidence');
select is(pg_temp.carrier(6,'complete',pg_temp.op(603),pg_temp.evidence(9))->>'status','recorded','New attempt can complete');
select is(pg_temp.shipping(6,'dispatch',604)->>'status','dispatched','New attempt can dispatch');
select is(public.shipping_tracking_manual_gate(pg_temp.admin_id(),pg_temp.snapshot(6)->>'reference','local',pg_temp.op(610),'claim',null,null),
  'true'::jsonb,'Manual tracking claims shared provider gate');
select is(public.shipping_tracking_manual_gate(pg_temp.admin_id(),pg_temp.snapshot(6)->>'reference','local',pg_temp.op(611),'claim',null,null),
  'false'::jsonb,'Second manual tracking cannot overlap');
select is(public.shipping_tracking_job('claim','local',pg_temp.op(612),null,null,null),null,'Worker cannot overlap a manual lease');
select is(public.shipping_tracking_manual_gate(pg_temp.admin_id(),pg_temp.snapshot(6)->>'reference','local',pg_temp.op(611),'release',480,null),
  'false'::jsonb,'Stale owner cannot release current lease');
select is(public.shipping_tracking_manual_gate(pg_temp.admin_id(),pg_temp.snapshot(6)->>'reference','local',pg_temp.op(610),'release',480,null),
  'true'::jsonb,'Manual 429 records provider cooldown');
select is(public.shipping_tracking_job('claim','local',pg_temp.op(612),null,null,null),null,'Worker respects manual Retry-After');
reset role;
update electroshop_private.shipping_tracking_gate set available_at=clock_timestamp()-interval '1 second' where environment='local';
set local role service_role;
select is(public.shipping_tracking_manual_gate(pg_temp.admin_id(),pg_temp.snapshot(6)->>'reference','local',pg_temp.op(611),'claim',null,null),
  'true'::jsonb,'Expired lease can be recovered');
select is(public.shipping_tracking_manual_gate(pg_temp.admin_id(),pg_temp.snapshot(6)->>'reference','local',pg_temp.op(610),'complete',null,pg_temp.evidence(9)),
  'false'::jsonb,'Expired owner cannot apply tracking');
select is(public.shipping_tracking_manual_gate(pg_temp.admin_id(),pg_temp.snapshot(6)->>'reference','local',pg_temp.op(611),'release',null,null),
  'true'::jsonb,'Current owner releases gate');
reset role;
update electroshop_private.shipping_tracking_gate set available_at=clock_timestamp()-interval '1 second' where environment='local';
select is(public.shipping_tracking_job('claim','test',pg_temp.op(605),null,null,null),null,'Worker does not claim a different environment');
select is(public.shipping_tracking_job('claim','local',pg_temp.op(605),null,null,null)->>'provider_id',pg_temp.op(909)::text,'Worker claims canonical provider ID');
select is(public.shipping_tracking_job('claim','local',pg_temp.op(606),null,null,null),null,'Same provider environment has only one worker lease');
select is(public.shipping_tracking_job('complete','local',pg_temp.op(606),
  (select order_id from electroshop_private.shipping_attempts where operation=pg_temp.op(603)),pg_temp.evidence(9),null)->>'updated','false','Stale worker cannot finish');
select is(public.shipping_tracking_job('complete','local',pg_temp.op(605),
  (select order_id from electroshop_private.shipping_attempts where operation=pg_temp.op(603)),pg_temp.evidence(9),null)->>'updated','true','Worker records verified observation');
select is(pg_temp.snapshot(6)->>'payment','approved','Worker leaves authoritative payment unchanged');
select is(pg_temp.snapshot(6)->>'total_cents','150','Recovery and tracking preserve original paid totals');
select is(pg_temp.carrier(6,'refresh',null,pg_temp.evidence(9))->>'status','delivered','Manual refresh still works and treats delivered as terminal');
select is((select count(*)::integer from electroshop_private.commercial_audit where action='shipping_tracking_refresh'
  and order_id=(select order_id from electroshop_private.shipping_attempts where operation=pg_temp.op(603))),1,'Repeated tracking produces no duplicate event');
select ok(pg_temp.place_carrier(7,7) ~ '^ES-' and pg_temp.observe(7,'qa-release-two-approved','approved')='recorded','Second recovery fixture paid');
select is(pg_temp.prepare(7),'ready_for_dispatch','Second recovery fixture prepared');
update electroshop_private.shipping_orders set origin_hash=null where order_id=(select id from electroshop_private.orders where reference=pg_temp.snapshot(7)->>'reference');
select throws_ok($$select pg_temp.carrier(7,'claim',pg_temp.op(607))$$,'P0101',null::text,'Historical order requires an explicit new quote');
select is(pg_temp.carrier(7,'select_rate',pg_temp.op(608),pg_temp.carrier_quote(10))->>'status','selected','Authorized administrator can requote historical order');
select is(pg_temp.snapshot(7)->>'total_cents','150','Historical requotation preserves the paid total');
select is(pg_temp.carrier(7,'claim',pg_temp.op(607))->>'send','true','Second recovery fixture attempts shipping');
select is(pg_temp.carrier(7,'failed',pg_temp.op(607),'{"rejection":"unauthenticated"}')->>'status','rejected','Provider authorization denial is recorded');
select is(pg_temp.observe(7,'qa-release-chargeback','charged_back'),'recorded','Authoritative chargeback is recorded');
select throws_ok($$select pg_temp.carrier(7,'release',pg_temp.op(607))$$,'P0102',null::text,'Reversal prevents recovery');
delete from public.admin_users where user_id=pg_temp.admin_id();
set local role service_role;
select throws_ok($$select pg_temp.shipping(1,'read',305)$$,'42501',null::text,'Revoked administrator is denied');
select throws_ok($$select pg_temp.carrier(7,'release',pg_temp.op(607))$$,'42501',null::text,'Revoked administrator cannot archive a rejected attempt');
select throws_ok($$select public.shipping_tracking_manual_gate(pg_temp.admin_id(),pg_temp.snapshot(6)->>'reference','local',pg_temp.op(611),'claim',null,null)$$,
  '42501',null::text,'Revoked administrator cannot claim the tracking gate');
reset role;
set local role anon;
select throws_ok($$select public.shipping_tracking_manual_gate(pg_temp.admin_id(),pg_temp.snapshot(6)->>'reference','local',pg_temp.op(611),'claim',null,null)$$,
  '42501',null::text,'Anonymous caller cannot access the tracking gate');
reset role;
select * from finish();
rollback;
