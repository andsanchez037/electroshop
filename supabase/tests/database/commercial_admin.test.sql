begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(44);

insert into auth.users(id,aud,role) values
 ('e1111111-1111-4111-8111-111111111111','authenticated','authenticated'),
 ('e2222222-2222-4222-8222-222222222222','authenticated','authenticated');
insert into public.admin_users(user_id) values ('e1111111-1111-4111-8111-111111111111');
insert into public.products(id,sku,name,description,category_id,price_cents,is_active,catalog_status) values
 ('e3333333-3333-4333-8333-333333333333','QA-CP11-SKU','Synthetic fixture','Synthetic','componentes',125,true,'verified');
insert into electroshop_private.inventory(product_id,physical,low_threshold) values ('e3333333-3333-4333-8333-333333333333',5,5);

create function pg_temp.token(i integer) returns text language sql as $$ select lpad(i::text,64,'c') $$;
create function pg_temp.place(i integer, with_provider boolean default true) returns text language plpgsql as $$
declare input jsonb:='{"method":"pickup","name":"Synthetic Buyer","email":"buyer@example.invalid","items":[{"sku":"QA-CP11-SKU","quantity":1}]}';
 config jsonb:='{"pickup":true,"reservation_minutes":20}';
 idem uuid:=('e5555555-5555-4555-8555-'||lpad(i::text,12,'0'))::uuid;
begin
  if with_provider then
    perform public.checkout_pro_attempt('claim',pg_temp.token(i),idem,input,config,125,'mock','local',null,null);
    return public.checkout_pro_attempt('ready',pg_temp.token(i),null,null,null,null,'mock','local','qa11-pref-'||i,'http://127.0.0.1/pedido/')#>>'{order,reference}';
  end if;
  return public.commercial_guest('create',pg_temp.token(i),idem,input,config)->>'reference';
end $$;
create function pg_temp.ref(i integer) returns text language sql as $$
  select public.commercial_guest('get',pg_temp.token(i),null,null,null)->>'reference';
$$;
create function pg_temp.admin_id(authorized boolean) returns uuid language sql as $$
  select case when authorized then 'e1111111-1111-4111-8111-111111111111' else 'e2222222-2222-4222-8222-222222222222' end::uuid;
$$;
create function pg_temp.read_admin(action text, filters jsonb default '{}', authorized boolean default true)
returns jsonb language sql as $$
  select public.commercial_admin_read(pg_temp.admin_id(authorized),action,filters);
$$;
create function pg_temp.change(i integer, action text, number integer, note text default null, payment text default null)
returns jsonb language sql as $$
  select public.commercial_admin_mutate(pg_temp.admin_id(true),action,pg_temp.ref(i),
    ('e6666666-6666-4666-8666-'||lpad(number::text,12,'0'))::uuid,note,payment);
$$;
create function pg_temp.adjust(delta integer, number integer)
returns jsonb language sql as $$
  select public.commercial_inventory_adjust(pg_temp.admin_id(true),'e3333333-3333-4333-8333-333333333333',delta,null,
    'Synthetic count',('e7777777-7777-4777-8777-'||lpad(number::text,12,'0'))::uuid);
$$;
create function pg_temp.event(i integer, payment text, event text, state text, refund integer default 0)
returns text language sql as $$
  select public.checkout_pro_observe('local','mock',event,payment,pg_temp.ref(i),state,125,refund,'MXN',clock_timestamp());
$$;
create function pg_temp.reconcile(number integer,result jsonb,authorized boolean default true)
returns text language sql as $$
  select public.commercial_admin_reconcile(pg_temp.admin_id(authorized),
    ('e6666666-6666-4666-8666-'||lpad(number::text,12,'0'))::uuid,result);
$$;

set local role anon;
select throws_ok($$select pg_temp.read_admin('orders')$$,'42501',null::text,'Anonymous cannot query admin order list');
reset role;
set local role authenticated;
select throws_ok($$select pg_temp.read_admin('customers','{"filter":"buyer@example.invalid"}')$$,'42501',null::text,'Ordinary authenticated users cannot search customers');
select throws_ok($$delete from electroshop_private.commercial_audit$$,'42501',null::text,'Audit cannot be edited with a customer session');
reset role;
set local role service_role;
select throws_ok($$select pg_temp.read_admin('orders','{}',false)$$,'42501',null::text,'Service wrapper checks actual membership');
select ok(pg_temp.place(1) ~ '^ES-','Synthetic order with verified stock');
select ok(pg_temp.place(2,false) ~ '^ES-','Unpaid order without provider attempt');
select is(pg_temp.read_admin('overview')->>'pending','2','Only active unpaid orders counted');
select is(pg_temp.read_admin('inventory','{"filter":"QA-CP11-SKU"}')#>>'{0,available}','3','Stock view accounts for both reservations');
select throws_ok($$select pg_temp.adjust(-4,1)$$,'23514',null::text,'Cannot remove reserved stock');
select is(pg_temp.adjust(2,2)->>'physical','7','Audited restock succeeds');
select is(pg_temp.adjust(2,2)->>'physical','7','Restock replay is idempotent');
select is((select row->>'actor' from jsonb_array_elements(pg_temp.read_admin('movements','{"product":"e3333333-3333-4333-8333-333333333333"}')) row
  where row->>'reason'='Synthetic count'),pg_temp.admin_id(true)::text,'Movement captures actor');
select is(pg_temp.read_admin('detail',jsonb_build_object('reference',pg_temp.ref(1)))#>>'{contact,email}','buyer@example.invalid','Authorized order detail includes contact');
select ok(not (pg_temp.read_admin('detail',jsonb_build_object('reference',pg_temp.ref(1))) ?| array['tracking_hash','idempotency_key','tracking_token']),'Admin detail protects tracking capability');
select is(jsonb_array_length(pg_temp.read_admin('customers','{"filter":"buyer@example.invalid"}')),2,'Exact customer search returns associated orders');
select throws_ok($$select pg_temp.read_admin('customers','{"filter":"example.invalid"}')$$,'23514',null::text,'No broad contact search');
select throws_ok($$select pg_temp.change(1,'prepare',1)$$,'23514',null::text,'Unpaid order cannot be prepared');
select throws_ok($$select pg_temp.change(1,'cancel',2,'Synthetic reason')$$,'23514',null::text,'Active hosted preference cannot be cancelled locally');
select is(pg_temp.change(2,'cancel',3,'Synthetic reason')->>'fulfillment','cancelled','Eligible unpaid order cancelled');
select is(pg_temp.read_admin('inventory','{"filter":"QA-CP11-SKU"}')#>>'{0,reserved}','1','Cancellation releases the held unit');
select is(pg_temp.event(1,'91','qa11-approved','approved'),'recorded','Verified synthetic payment allocates stock');
select throws_ok($$select pg_temp.change(1,'ready_dispatch',4)$$,'23514',null::text,'Cannot skip preparation');
select is(pg_temp.change(1,'prepare',5)->>'fulfillment','preparing','Approved order can enter preparation');
select is(pg_temp.change(1,'prepare',5)->>'fulfillment','preparing','Replay returns original result');
select is(pg_temp.change(1,'ready_dispatch',6)->>'fulfillment','ready_for_dispatch','Paid preparation can become ready for dispatch');
select throws_ok($$select pg_temp.change(1,'ship',7)$$,'23514',null::text,'Shipment is not a permitted action');
select is(pg_temp.change(1,'refund_request',8,'Synthetic refund request')->>'payment','approved','Refund request does not alter financial state');
select is(pg_temp.read_admin('overview')->>'gross','125','Gross includes verified payment only');
select is(jsonb_array_length(pg_temp.read_admin('orders','{"payment":"approved","fulfillment":"ready_for_dispatch"}')),1,'Server combines payment and fulfillment filters');
select is(pg_temp.change(1,'reconcile_claim',9,null,'91')->>'reference',pg_temp.ref(1),'Reconciliation has an auditable claim');
select is(pg_temp.reconcile(9,null),'failed','Provider failure is recorded');
select throws_ok($$select pg_temp.reconcile(9,'{}',false)$$,'42501',null::text,'Reconciliation completion rechecks admin membership');
select throws_ok($$select pg_temp.reconcile(9,jsonb_build_object('payment','92','reference',pg_temp.ref(1)))$$,'23514',null::text,'Different provider ID cannot be reconciled');
select is(pg_temp.reconcile(9,jsonb_build_object('payment','91','reference',pg_temp.ref(1),'environment','local',
  'provider','mock','preference','qa11-pref-1','merchant_order','111','merchant_reference',pg_temp.ref(1),'currency','MXN','status','refunded','cents',125,'refund',125,'observed',clock_timestamp())),'recorded','Provider-confirmed refund settles reconciliation');
select is(pg_temp.reconcile(9,null),'duplicate','Reconciliation cannot settle twice');
select is(pg_temp.read_admin('overview')->>'net','0','Verified net subtracts recorded refund');
select is(pg_temp.read_admin('overview','{"start":"2000-01-01","end":"2000-01-02"}')->>'orders','0','UTC date filters exclude outside orders');
select is(pg_temp.read_admin('inventory','{"filter":"QA-CP11-SKU"}')#>>'{0,physical}','6','Refund does not replenish physically allocated stock');
select is(pg_temp.read_admin('payments','{"payment":"refunded"}')#>>'{0,refunded_cents}','125','Provider-confirmed refund listed');
reset role;

with added as (
  insert into electroshop_private.orders(idempotency_key,request_hash,tracking_hash,delivery_cents,delivery_method,expires_at)
    select gen_random_uuid(),sha256(convert_to(i::text,'UTF8')),sha256(convert_to('pagination'||i,'UTF8')),0,'pickup',now()
    from generate_series(1,25) i returning id
)
insert into electroshop_private.order_contacts(order_id,customer_name,email)
  select id,'Pagination Fixture','paging@example.invalid' from added;
set local role service_role;
select is(jsonb_array_length(pg_temp.read_admin('orders','{"filter":"Pagination Fixture","offset":0}')),21,'First page returns a bounded continuation marker');
select is(jsonb_array_length(pg_temp.read_admin('orders','{"filter":"Pagination Fixture","offset":20}')),5,'Second page returns only remaining orders');
select is(jsonb_array_length(pg_temp.read_admin('detail',jsonb_build_object('reference',pg_temp.ref(1)))->'history'),9,'History records successful actions once and provider failure');
reset role;
delete from public.admin_users where user_id=pg_temp.admin_id(true);
set local role service_role;
select throws_ok($$select pg_temp.read_admin('detail',jsonb_build_object('reference',pg_temp.ref(1)))$$,'42501',null::text,'Revocation blocks private detail immediately');
select throws_ok($$select pg_temp.change(1,'prepare',5)$$,'42501',null::text,'Revocation also blocks idempotent replay');
reset role;
select * from finish();
rollback;
