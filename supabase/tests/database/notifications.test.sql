begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(29);
update electroshop_private.notification_outbox set next_attempt_at=clock_timestamp()+interval '1 day' where status='queued';

insert into auth.users(id,aud,role) values ('f2145678-1111-4111-8111-111111111111','authenticated','authenticated');
insert into public.admin_users(user_id) values ('f2145678-1111-4111-8111-111111111111');
insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status) values
 ('f2145678-2222-4222-8222-222222222222','QA-CP13-SKU','Synthetic fixture','Synthetic','componentes',100,true,'verified');
insert into electroshop_private.inventory(product_id,physical) values ('f2145678-2222-4222-8222-222222222222',5);

create function pg_temp.ident(i integer) returns uuid language sql as $$
  select ('f2145678-3333-4333-8333-'||lpad(i::text,12,'0'))::uuid
$$;
create function pg_temp.order_ref() returns text language sql as $$
  select public.commercial_guest('get',repeat('d',64),null,null,null)->>'reference'
$$;
create function pg_temp.admin_id() returns uuid language sql as $$ select 'f2145678-1111-4111-8111-111111111111'::uuid $$;
create function pg_temp.claim(n integer, channel text default 'email') returns jsonb language sql as $$
  select public.notification_work('claim',null,pg_temp.ident(n),channel,jsonb_build_object('provider',case when channel='email' then 'resend' else 'meta' end))
$$;
create function pg_temp.finish(job uuid, n integer, payload jsonb) returns jsonb language sql as $$
  select public.notification_work('complete',job,pg_temp.ident(n),'email','{"provider":"resend"}'::jsonb||payload)
$$;
create function pg_temp.job(event_name text, channel_name text default 'email') returns uuid language sql as $$
  select n.id from electroshop_private.notification_outbox n join electroshop_private.orders o on o.id=n.order_id
  where o.reference=pg_temp.order_ref() and n.event=event_name and n.channel=channel_name
$$;

set local role anon;
select throws_ok($$select * from electroshop_private.notification_outbox$$,'42501',null::text,'Anonymous cannot query the outbox');
reset role;
set local role authenticated;
select throws_ok($$select pg_temp.claim(1)$$,'42501',null::text,'Authenticated role cannot claim messages');
reset role;
select throws_ok($$select public.notification_admin(pg_temp.ident(4),'list','{}')$$,'42501',null::text,'Admin membership required');

select ok(public.checkout_pro_attempt('claim',repeat('d',64),pg_temp.ident(999),
  '{"method":"pickup","name":"Synthetic Buyer","email":"buyer@example.invalid","items":[{"sku":"QA-CP13-SKU","quantity":1}]}',
  '{"pickup":true,"reservation_minutes":20}',100,'mock','local',null,null)#>>'{order,reference}' ~ '^ES-','Order and first outbox event are atomic');
select is(public.checkout_pro_attempt('ready',repeat('d',64),null,null,null,null,'mock','local','qa13-preference','http://127.0.0.1/pedido/')->>'state','ready','Synthetic preference recorded');
select ok(pg_temp.job('order_received') is not null and pg_temp.job('order_received','whatsapp') is null,'Email default and no WhatsApp without consent');
select is(pg_temp.claim(1)->>'event','order_received','Worker acquires only a due email');
select ok(pg_temp.claim(2) is null,'A second worker cannot claim a leased job');
select throws_ok($$select pg_temp.finish(pg_temp.job('order_received'),2,'{"status":"accepted","provider_id":"synthetic-email-id"}')$$,'23505',null::text,'Wrong lease cannot mark a send');
select is(pg_temp.finish(pg_temp.job('order_received'),1,'{"status":"queued","failure":"rate_limited"}')->>'status','queued','Definite pre-send limit produces a retry');
select ok(pg_temp.claim(3) is null,'Retry respects backoff');
update electroshop_private.notification_outbox set next_attempt_at=clock_timestamp() where id=pg_temp.job('order_received');
select ok(pg_temp.claim(3) is not null,'A due retry can reacquire a lease');
update electroshop_private.notification_outbox set lease_until=clock_timestamp()-interval '1 second' where id=pg_temp.job('order_received');
select ok(pg_temp.claim(4) is null,'Lost worker leases become ambiguous instead of resending');
select throws_ok($$select public.notification_admin(pg_temp.admin_id(),'retry',jsonb_build_object('id',pg_temp.job('order_received')))$$,
  '23514',null::text,'Ambiguous delivery cannot be retried by an operator');
select is(public.notification_webhook('resend','qa13-deliver','synthetic-email-id','delivered',clock_timestamp(),pg_temp.job('order_received')),true,'Signed provider evidence can reconcile an ambiguous delivery');
select is(public.notification_webhook('resend','qa13-deliver','synthetic-email-id','delivered',clock_timestamp(),pg_temp.job('order_received')),false,'Duplicate provider event ignored');
select is(public.notification_webhook('resend','qa13-sent','synthetic-email-id','accepted',clock_timestamp()-interval '1 minute',null),true,'Late acceptance can be recorded without reversing delivery');
select is((select status from electroshop_private.notification_outbox where id=pg_temp.job('order_received')),'delivered','Delivery state is preserved');
select ok(not ((select payload from electroshop_private.notification_outbox where id=pg_temp.job('order_received')) ?| array['email','phone','tracking_token','address']), 'Outbox payload contains no contact or private access capability');

alter table electroshop_private.notification_outbox add constraint qa_projection_failure check (event<>'payment_approved') not valid;
select is(public.checkout_pro_verified_observation('local','mock','qa13-ok','7813',pg_temp.order_ref(),pg_temp.order_ref(),
  'qa13-preference','1813','approved',100,0,'MXN',clock_timestamp(),null),'recorded','Projection failure cannot roll back payment or inventory allocation');
select is((select physical from electroshop_private.inventory where product_id='f2145678-2222-4222-8222-222222222222'),4,'Inventory allocation is retained');
alter table electroshop_private.notification_outbox drop constraint qa_projection_failure;
select is(pg_temp.claim(5)->>'event','payment_approved','Worker repairs the durable projection failure');
select is(pg_temp.finish(pg_temp.job('payment_approved'),5,'{"status":"failed","failure":"rejected"}')->>'status','failed','Definite rejection is terminal until operator acts');
select is(public.notification_admin(pg_temp.admin_id(),'retry',jsonb_build_object('id',pg_temp.job('payment_approved')))->>'status','queued','Admin retry is restricted and auditable');
delete from public.admin_users where user_id=pg_temp.admin_id();
select throws_ok($$select public.notification_admin(pg_temp.admin_id(),'history',jsonb_build_object('id',pg_temp.job('payment_approved')))$$,
  '42501',null::text,'Revocation also closes notification history');
select throws_ok($$select public.checkout_notification_attempt(repeat('e',64),pg_temp.ident(997),'{}','{}',100,'mock','local',null)$$,
  '23514',null::text,'Optional consent requires a validated Mexican delivery number');
select ok(public.checkout_notification_attempt(repeat('e',64),pg_temp.ident(997),
  '{"method":"manual","name":"Synthetic Buyer","email":"buyer@example.invalid","phone":"+525555550123","items":[{"sku":"QA-CP13-SKU","quantity":1}],"address":{"postal_code":"82000","state":"Sinaloa","municipality":"Mazatlán","neighborhood":"Centro","street":"Prueba","exterior":"1"}}',
  '{"delivery_cents":0,"reservation_minutes":20}',100,'mock','local',null)#>>'{order,reference}' ~ '^ES-','Consent is stored atomically with a delivery order');
select is((select count(*) from electroshop_private.notification_outbox n join electroshop_private.orders o on o.id=n.order_id
  where o.idempotency_key=pg_temp.ident(997) and n.event='order_received'),2::bigint,'Both channels are queued only after explicit consent');
select is(pg_temp.claim(6,'whatsapp')->>'event','order_received','Optional channel uses its own claim');

select * from finish();
rollback;
