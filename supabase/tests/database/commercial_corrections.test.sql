begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(72);

insert into auth.users(id,aud,role) values
 ('f1111111-1111-4111-8111-111111111111','authenticated','authenticated'),
 ('f2222222-2222-4222-8222-222222222222','authenticated','authenticated');
insert into public.admin_users(user_id) values ('f1111111-1111-4111-8111-111111111111');
insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status) values
 ('f3333333-3333-4333-8333-333333333333','QA-CORRECTIONS','Synthetic fixture','Synthetic','componentes',125,true,'verified');
insert into electroshop_private.inventory(product_id,physical) values ('f3333333-3333-4333-8333-333333333333',5);

create function pg_temp.token(i integer) returns text language sql as $$ select lpad(i::text,64,'d') $$;
create function pg_temp.place(i integer, field text default null, field_length integer default null)
returns text language plpgsql as $$
declare input jsonb:='{"method":"manual","name":"Synthetic Buyer","email":"buyer@example.invalid","phone":"+525550001234",
  "items":[{"sku":"QA-CORRECTIONS","quantity":1}],"address":{"postal_code":"01000","state":"Fixture",
  "municipality":"Fixture","neighborhood":"Fixture","street":"Fixture","exterior":"12","interior":"A","instructions":"Sample"}}';
  idem uuid:=('f5555555-5555-4555-8555-'||lpad(i::text,12,'0'))::uuid;
begin
  if field is not null then input:=jsonb_set(input,array['address',field],to_jsonb(repeat('á',field_length))); end if;
  perform public.checkout_pro_attempt('claim',pg_temp.token(i),idem,input,'{"delivery_cents":100,"reservation_minutes":20}',225,'mercadopago','test',null,null);
  return public.checkout_pro_attempt('ready',pg_temp.token(i),null,null,null,null,'mercadopago','test','qa-correction-'||i,'https://example.invalid/checkout/')#>>'{order,reference}';
end $$;
create function pg_temp.guest(i integer) returns jsonb language sql as $$
  select public.commercial_guest('get',pg_temp.token(i),null,null,null);
$$;
create function pg_temp.ref(i integer) returns text language sql as $$ select pg_temp.guest(i)->>'reference'; $$;
create function pg_temp.check_payment(event text, id text, preference text, ref text, merchant_ref text,
  amount integer default 225, currency text default 'MXN', merchant_order text default '501', age interval default '0 seconds')
returns text language sql as $$
  select public.checkout_pro_verified_observation('test','mercadopago',event,id,ref,merchant_ref,preference,merchant_order,
    'approved',amount,0,currency,clock_timestamp()+age,null);
$$;
create function pg_temp.admin_id() returns uuid language sql as $$ select 'f1111111-1111-4111-8111-111111111111'::uuid $$;
create function pg_temp.exceptions(ref text default null) returns jsonb language sql as $$
  select public.commercial_payment_exceptions(pg_temp.admin_id(),ref,0);
$$;

select ok(to_regclass('electroshop_private.order_contact_email') is not null,'Original email lookup index retained');
select ok(to_regclass('electroshop_private.order_contacts_email') is null,'Duplicate email index removed');
select ok(to_regclass('electroshop_private.order_contacts_phone') is null and to_regclass('electroshop_private.order_contact_phone') is null,'Duplicate raw phone indexes removed');
select ok(to_regclass('electroshop_private.order_contact_phone_normalized') is not null,'Normalized exact phone lookup indexed');
select ok((select relrowsecurity from pg_class where oid='electroshop_private.payment_exceptions'::regclass),'Exception table uses RLS');
set local role anon;
select throws_ok($$select pg_temp.check_payment('unsigned','90',null,null,null)$$,'42501',null::text,'Anonymous cannot create exceptions');
select throws_ok($$select pg_temp.exceptions()$$,'42501',null::text,'Anonymous cannot list exceptions');
reset role;
set local role authenticated;
select throws_ok($$select * from electroshop_private.payment_exceptions$$,'42501',null::text,'Authenticated cannot bypass the admin gateway');
reset role;
set local role service_role;
select throws_ok($$select public.commercial_payment_exceptions('f2222222-2222-4222-8222-222222222222',null,0)$$,'42501',null::text,'Admin membership is verified');
select ok(pg_temp.place(1,'street',120) ~ '^ES-','Street maximum accepted');
select ok(pg_temp.place(2,'exterior',20) ~ '^ES-','Exterior maximum accepted');
select ok(pg_temp.place(3,'interior',20) ~ '^ES-','Interior maximum accepted');
select ok(pg_temp.place(4,'instructions',200) ~ '^ES-','Instructions maximum accepted');
select throws_ok($$select pg_temp.place(11,'street',121)$$,'23514',null::text,'Street maximum plus one rejected');
select throws_ok($$select pg_temp.place(12,'exterior',21)$$,'23514',null::text,'Exterior maximum plus one rejected');
select throws_ok($$select pg_temp.place(13,'interior',21)$$,'23514',null::text,'Interior maximum plus one rejected');
select throws_ok($$select pg_temp.place(14,'instructions',201)$$,'23514',null::text,'Instructions maximum plus one rejected');
select is(jsonb_array_length(public.commercial_admin_read(pg_temp.admin_id(),'customers','{"filter":"525550001234"}')),4,'Exact lookup tolerates an optional plus prefix');
select throws_ok($$select public.checkout_pro_observe('test','mercadopago','bypass','99',pg_temp.ref(1),'approved',225,0,'MXN',now())$$,'42501',null::text,'Legacy RPC cannot apply Mercado Pago payments');
select throws_ok($$select public.commercial_payment_event('mock','mock-bypass','99',pg_temp.ref(1),'approved',225,0,'MXN',now())$$,
  '42501',null::text,'Local mock bridge cannot alter a real provider order');
select is(pg_temp.check_payment('unverified','99',null,pg_temp.ref(1),pg_temp.ref(1)),'unassociated','Reference alone cannot associate a payment');
select is(jsonb_array_length(pg_temp.exceptions()),0,'Unassociated payment cannot create arbitrary exceptions');
select is(pg_temp.check_payment('wrong-amount','91','qa-correction-1',pg_temp.ref(1),pg_temp.ref(1),224),'exception','Wrong amount creates durable exception');
select is(pg_temp.check_payment('wrong-amount','91','qa-correction-1',pg_temp.ref(1),pg_temp.ref(1),224),'duplicate','Recorded exception deduplicates webhook retry');
select is(pg_temp.check_payment('wrong-currency','91','qa-correction-1',pg_temp.ref(1),pg_temp.ref(1),225,'USD'),'exception','Wrong currency creates durable exception');
select is(pg_temp.check_payment('wrong-reference','91','qa-correction-1',pg_temp.ref(2),pg_temp.ref(1)),'exception','Wrong reference attaches to proven preference order');
select is(pg_temp.check_payment('merchant-reference','91','qa-correction-1',pg_temp.ref(1),pg_temp.ref(2)),'exception','Merchant reference must also agree');
select is(jsonb_array_length(pg_temp.exceptions(pg_temp.ref(1))),3,'Only sanitized categories are stored per linked payment');
select is(jsonb_array_length(pg_temp.exceptions(pg_temp.ref(2))),0,'Wrong claimed reference cannot flag another order');
select is(pg_temp.guest(1)->>'payment','pending','Invalid observations cannot approve payment');
select is(pg_temp.guest(1)->>'resume_allowed','false','Guest status disables retries while an exception is open');
select throws_ok($$select public.checkout_pro_attempt('claim',pg_temp.token(1),null,null,null,null,'mercadopago','test',null,null)$$,
  'P0102',null::text,'Hosted redirect cannot resume with a payment exception open');
select is(pg_temp.guest(1)->>'fulfillment','awaiting_payment','Invalid observations preserve fulfillment state');
select is(public.commercial_admin_read(pg_temp.admin_id(),'inventory','{"filter":"QA-CORRECTIONS"}')#>>'{0,physical}','5','Invalid observations do not allocate inventory');
select is(pg_temp.check_payment('corrected','91','qa-correction-1',pg_temp.ref(1),pg_temp.ref(1)),'recorded','Fully verified observation applies once');
select is(jsonb_array_length(pg_temp.exceptions()),0,'New valid observation closes its exceptions');
select is(pg_temp.check_payment('older-invalid','91','qa-correction-1',pg_temp.ref(1),pg_temp.ref(1),224,'MXN','501',interval '-1 minute'),'exception','Older mismatch is stored as resolved evidence');
select is(jsonb_array_length(pg_temp.exceptions()),0,'Older mismatch does not reopen the review hold');
select is(pg_temp.check_payment('wrong-preference','91','qa-correction-2',pg_temp.ref(2),pg_temp.ref(2)),'exception','Reassigned payment remains anchored to original verified order');
select is(pg_temp.check_payment('wrong-merchant-order','91','qa-correction-1',pg_temp.ref(1),pg_temp.ref(1),225,'MXN','999'),'exception','Merchant order cannot change for an already bound payment');
select is(pg_temp.check_payment('unavailable-link','91',null,pg_temp.ref(1),null),'exception','Previously verified payment can flag a now missing association');
select throws_ok($$select public.commercial_admin_mutate(pg_temp.admin_id(),'prepare',pg_temp.ref(1),'f6666666-6666-4666-8666-666666666666',null,null)$$,
  'P0102',null::text,'Open exception blocks preparation under the order lock');
select is(public.commercial_admin_mutate(pg_temp.admin_id(),'reconcile_claim',pg_temp.ref(1),'f7777777-7777-4777-8777-777777777777',null,'91')->>'reference',pg_temp.ref(1),'Reconciliation claim identifies the order');
select is(public.commercial_admin_reconcile(pg_temp.admin_id(),'f7777777-7777-4777-8777-777777777777',
  jsonb_build_object('environment','test','provider','mercadopago','payment','91','reference',pg_temp.ref(1),'merchant_reference',pg_temp.ref(1),
    'preference','qa-correction-1','merchant_order','501','status','approved','cents',225,'refund',0,'currency','MXN','observed',clock_timestamp())),
  'recorded','Audited reconciliation closes a verified exception');
select is(jsonb_array_length(pg_temp.exceptions()),0,'Resolved incidents leave the open queue');
select is(public.commercial_admin_mutate(pg_temp.admin_id(),'prepare',pg_temp.ref(1),'f6666666-6666-4666-8666-666666666666',null,null)->>'fulfillment',
  'preparing','Fulfillment resumes after verification');
select is(public.commercial_admin_read(pg_temp.admin_id(),'inventory','{"filter":"QA-CORRECTIONS"}')#>>'{0,physical}','4','Reconciliation never allocates twice');
-- A different preference cannot reassign a payment first observed with an amount mismatch.
select is(pg_temp.check_payment('pre-ledger-mismatch','92','qa-correction-3',pg_temp.ref(3),pg_temp.ref(3),224,'MXN','503'),'exception','First association survives an amount mismatch');
select is(pg_temp.check_payment('pre-ledger-different-merchant','92','qa-correction-3',pg_temp.ref(3),pg_temp.ref(3),225,'MXN','999'),'exception','Same preference cannot substitute another merchant order before the first ledger entry');
select is(pg_temp.check_payment('pre-ledger-different-merchant','92','qa-correction-3',pg_temp.ref(3),pg_temp.ref(3),225,'MXN','999'),'duplicate','Merchant conflict delivery is idempotent');
select is(pg_temp.guest(3)->>'payment','pending','A different merchant order cannot change payment state');
select is(pg_temp.guest(3)->>'fulfillment','awaiting_payment','A different merchant order cannot change fulfillment');
select ok(not (pg_temp.exceptions(pg_temp.ref(3))->0 ? 'merchant_order_id'),'Administration receives sanitized evidence');
select is(pg_temp.check_payment('pre-ledger-conflict','92','qa-correction-4',pg_temp.ref(4),pg_temp.ref(4),225,'MXN','504'),'exception','Contradictory preference cannot allocate another order before the first ledger record');
select is(pg_temp.check_payment('pre-ledger-conflict','92','qa-correction-4',pg_temp.ref(4),pg_temp.ref(4),225,'MXN','504'),'duplicate','Conflicting event is idempotent');
select ok(pg_temp.exceptions(pg_temp.ref(3)) @> '[{"provider_id":"92","code":"association_conflict"}]','Conflict remains visible on the original order');
select is(jsonb_array_length(pg_temp.exceptions(pg_temp.ref(4))),0,'Contradictory preference does not attach evidence to the second order');
select is(pg_temp.guest(3)->>'payment','pending','Original order remains unpaid during conflict');
select is(pg_temp.guest(4)->>'payment','pending','Second order remains unpaid during conflict');
select is(public.commercial_admin_read(pg_temp.admin_id(),'inventory','{"filter":"QA-CORRECTIONS"}')#>>'{0,physical}','4','Conflicting observation preserves physical inventory');
select is(public.commercial_admin_read(pg_temp.admin_id(),'inventory','{"filter":"QA-CORRECTIONS"}')#>>'{0,reserved}','3','Conflicting observation preserves reservations');
select is(pg_temp.check_payment('pre-ledger-stale','92','qa-correction-3',pg_temp.ref(3),pg_temp.ref(3),225,'MXN','503',interval '-1 minute'),'stale','Older valid observation does not bypass newer unresolved conflict');
select is(pg_temp.check_payment('pre-ledger-stale','92','qa-correction-3',pg_temp.ref(3),pg_temp.ref(3),225,'MXN','503',interval '-1 minute'),'duplicate','Stale event is durably deduplicated');
select is(public.commercial_admin_mutate(pg_temp.admin_id(),'reconcile_claim',pg_temp.ref(3),'f8888888-8888-4888-8888-888888888888',null,'92')->>'reference',pg_temp.ref(3),'Reconciliation targets the original association');
select is(public.commercial_admin_reconcile(pg_temp.admin_id(),'f8888888-8888-4888-8888-888888888888',
  jsonb_build_object('environment','test','provider','mercadopago','payment','92','reference',pg_temp.ref(3),'merchant_reference',pg_temp.ref(3),
    'preference','qa-correction-3','merchant_order','503','status','approved','cents',225,'refund',0,'currency','MXN','observed',clock_timestamp())),
  'recorded','Fresh verified reconciliation can approve the original order');
select is(pg_temp.guest(3)->>'payment','approved','Original order alone receives approval');
select is(pg_temp.guest(4)->>'payment','pending','Other order stays unpaid after reconciliation');
select is(jsonb_array_length(pg_temp.exceptions()),0,'Successful review closes open evidence');
select is(jsonb_array_length(pg_temp.exceptions(pg_temp.ref(3))),2,'Both historical exceptions remain available');
select is(public.commercial_admin_read(pg_temp.admin_id(),'inventory','{"filter":"QA-CORRECTIONS"}')#>>'{0,physical}','3','Only one physical allocation was made');
select is(public.commercial_admin_read(pg_temp.admin_id(),'inventory','{"filter":"QA-CORRECTIONS"}')#>>'{0,reserved}','2','Only original order reservation was allocated');
reset role;
select is((select distinct merchant_order_id from electroshop_private.payment_exceptions
  where provider_id='92' and merchant_order_id is not null),'503','Only the original canonical merchant order was retained');
select * from finish();
rollback;
