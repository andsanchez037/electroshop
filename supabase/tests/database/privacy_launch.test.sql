begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(40);

insert into auth.users(id,aud,role) values ('e2145678-1111-4111-8111-111111111111','authenticated','authenticated');
insert into public.admin_users(user_id) values ('e2145678-1111-4111-8111-111111111111');
insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status) values
 ('e2145678-2222-4222-8222-222222222222','QA-CP14-SKU','Synthetic fixture','Synthetic','componentes',100,true,'verified');
insert into electroshop_private.inventory(product_id,physical) values ('e2145678-2222-4222-8222-222222222222',5);

create function pg_temp.ident(i integer) returns uuid language sql as $$
  select ('e2145678-3333-4333-8333-'||lpad(i::text,12,'0'))::uuid
$$;
create function pg_temp.admin_id() returns uuid language sql as $$ select 'e2145678-1111-4111-8111-111111111111'::uuid $$;
create function pg_temp.snapshot() returns jsonb language sql as $$ select public.commercial_guest('get',repeat('b',64),null,null,null) $$;
create function pg_temp.order_id() returns uuid language sql as $$
  select id from electroshop_private.orders where idempotency_key=pg_temp.ident(1)
$$;
create function pg_temp.policy(value text default 'a') returns jsonb language sql as $$
  select jsonb_build_object('fixture',true,'terms',true,'privacy',true,'marketing',false,
    'versions',jsonb_object_agg(name,'fixture-v1'),'digests',jsonb_object_agg(name,repeat(value,64)))
  from unnest(array['privacidad','terminos','envios','devoluciones','cancelaciones','garantias','contacto']) name
$$;
create function pg_temp.place(policy jsonb,mode text default 'local') returns jsonb language sql as $$
  select public.checkout_policy_attempt(repeat('b',64),pg_temp.ident(1),
    '{"method":"manual","name":"Synthetic Buyer","email":"buyer@example.invalid","phone":"+525555550123","items":[{"sku":"QA-CP14-SKU","quantity":1}],"address":{"postal_code":"82000","state":"Sinaloa","municipality":"Mazatlán","neighborhood":"Centro","street":"Prueba","exterior":"1"}}',
    '{"delivery_cents":25,"reservation_minutes":20}',125,case when mode='local' then 'mock' else 'mercadopago' end,mode,null,policy,false)
$$;
create function pg_temp.private_request() returns uuid language sql as $$
  select id from electroshop_private.privacy_requests where order_id=pg_temp.order_id()
$$;
create function pg_temp.handle(action text, days integer default null) returns text language sql as $$
  select public.commercial_privacy(pg_temp.admin_id(),action,jsonb_build_object('id',pg_temp.private_request()),days)->>'status'
$$;

set local role anon;
select throws_ok($$select * from electroshop_private.order_policy_acceptance$$,'42501',null::text,'Policy receipts are private');
reset role;
set local role authenticated;
select throws_ok($$select public.commercial_launch_readiness(pg_temp.admin_id())$$,'42501',null::text,'Client role cannot query launch RPC');
reset role;
select throws_ok($$select public.commercial_launch_readiness(pg_temp.ident(99))$$,'42501',null::text,'Launch RPC checks current membership');
select throws_ok($$select pg_temp.place(pg_temp.policy()-'terms')$$,'23514',null::text,'Terms require explicit acceptance');
select throws_ok($$select pg_temp.place(pg_temp.policy()-'privacy')$$,'23514',null::text,'Privacy notice requires acknowledgement');
select throws_ok($$select pg_temp.place(pg_temp.policy(),'live')$$,'23514',null::text,'Local fixtures cannot authorize live payment');
select ok(pg_temp.place(pg_temp.policy())#>>'{order,reference}' ~ '^ES-','Accepted local policy and order committed together');
select is((select versions->>'privacidad' from electroshop_private.order_policy_acceptance where order_id=pg_temp.order_id()),'fixture-v1','Receipt preserves the policy version');
select ok((select not marketing_opt_in from electroshop_private.order_policy_acceptance where order_id=pg_temp.order_id()),'Marketing is independent and off by default');
select throws_ok($$select pg_temp.place(pg_temp.policy('c'))$$,'23505',null::text,'Content cannot silently change under an accepted version');
select ok(pg_temp.place(pg_temp.policy()||jsonb_build_object('published_digests',pg_temp.policy('d')->'digests')) is not null,
  'Legacy local fixture can retry the original order');
select is((select published_digests from electroshop_private.order_policy_acceptance where order_id=pg_temp.order_id()),null,
  'A legacy receipt does not acquire a hash from a later request');
select throws_ok($$select pg_temp.place(pg_temp.policy()||jsonb_build_object('published_digests',pg_temp.policy('e')->'digests'))$$,
  '23505',null::text,'An established published digest is immutable');
set local role anon;
select throws_ok($$select public.tracking_recovery_mail_claim()$$,'42501',null::text,'Anonymous caller cannot claim encrypted mail');
select throws_ok($$select public.catalog_refresh_job('claim',gen_random_uuid())$$,'42501',null::text,'Anonymous caller cannot trigger catalog rebuild');
select throws_ok($$select public.shipping_tracking_job('claim','local',gen_random_uuid(),null,null,null)$$,'42501',null::text,'Anonymous caller cannot poll shipping');
reset role;
select ok(public.tracking_recovery_issue(pg_temp.ident(30),pg_temp.snapshot()->>'reference','wrong@example.invalid',repeat('a',64),repeat('b',184),15),
  'Incorrect email has the same response');
select ok(public.tracking_recovery_issue(pg_temp.ident(31),'ES-FEDCBA9876543210','buyer@example.invalid',repeat('a',64),repeat('b',184),15),
  'Unknown reference has the same response');
select is(public.tracking_recovery_mail_claim(),null,'Invalid requests enqueue nothing');
select ok(public.tracking_recovery_issue(pg_temp.ident(32),pg_temp.snapshot()->>'reference','buyer@example.invalid',repeat('a',64),repeat('b',184),15),
  'Matching email has the same response');
select is(public.tracking_recovery_mail_claim()->>'id',pg_temp.ident(32)::text,'Worker claims exactly the matching encrypted payload');
select is(public.tracking_recovery_mail_claim(),null,'Encrypted delivery payload is removed on claim');
update electroshop_private.tracking_recovery set expires_at=clock_timestamp()-interval '1 minute' where id=pg_temp.ident(32);
select ok(not public.tracking_recovery_redeem(repeat('a',64),repeat('b',64)),'Expired capability cannot be redeemed');
update electroshop_private.tracking_recovery set expires_at=clock_timestamp()+interval '5 minutes' where id=pg_temp.ident(32);
select ok(public.tracking_recovery_redeem(repeat('a',64),encode(sha256(convert_to(repeat('e',64),'UTF8')),'hex')),'Valid capability is exchanged once');
select ok(not public.tracking_recovery_redeem(repeat('a',64),repeat('c',64)),'Recovery capability cannot be replayed');
select is(public.commercial_guest('get',repeat('e',64),null,null,null)->>'reference',pg_temp.snapshot()->>'reference',
  'New view capability and old tracking link reach the same order');
select is(public.commercial_launch_readiness(pg_temp.admin_id())#>>'{local,policies}','true','Readiness reflects local policy evidence');
select is(public.commercial_privacy(pg_temp.admin_id(),'receive',jsonb_build_object('reference',pg_temp.snapshot()->>'reference','kind','cancellation'),null)->>'status','received','Administrator records a narrowly scoped privacy request');
select throws_ok($$select pg_temp.handle('erase',1)$$,'23514',null::text,'Erasure requires verified request identity');
select is(pg_temp.handle('verify'),'identity_verified','Identity confirmation is recorded');
select throws_ok($$select pg_temp.handle('erase',1)$$,'23514',null::text,'Erasure is blocked while an order has an active reserve');
select is(public.checkout_pro_attempt('ready',repeat('b',64),null,null,null,null,'mock','local','qa14-preference','http://127.0.0.1/pedido/')->>'state','ready','Checkout remains compatible with hosted preference');
select is(public.checkout_pro_verified_observation('local','mock','qa14-paid','9214',pg_temp.snapshot()->>'reference',pg_temp.snapshot()->>'reference',
  'qa14-preference','6814','approved',125,0,'MXN',clock_timestamp(),null),'recorded','Verified payment records allocation');
update electroshop_private.orders set fulfillment_state='delivered',updated_at=clock_timestamp()-interval '5 days' where id=pg_temp.order_id();
select throws_ok($$select pg_temp.handle('erase',null)$$,'23514',null::text,'No destructive retention when unconfigured');
select is(pg_temp.handle('erase',1),'completed','Due authorized erasure retires only operational contact data');
select ok(not exists(select 1 from electroshop_private.order_addresses where order_id=pg_temp.order_id())
  and (select phone is null and email like 'redacted+%' from electroshop_private.order_contacts where order_id=pg_temp.order_id()),'Old address and contact details are gone');
select throws_ok($$select pg_temp.snapshot()$$,'P0002',null::text,'Previous tracking capability is invalidated');
select throws_ok($$select public.commercial_guest('get',repeat('e',64),null,null,null)$$,'P0002',null::text,'Erasure also invalidates recovered view capability');
select is((select count(*) from electroshop_private.payments where order_id=pg_temp.order_id() and status='approved'),1::bigint,'Payment evidence survives erasure');
select ok(exists(select 1 from electroshop_private.inventory_movements where order_id=pg_temp.order_id() and reason='payment_approved')
  and exists(select 1 from electroshop_private.order_policy_acceptance where order_id=pg_temp.order_id()),'Inventory evidence and policy receipt survive erasure');

select * from finish();
rollback;
