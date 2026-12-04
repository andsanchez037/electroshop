begin;

alter table electroshop_private.shipping_attempts add column rejection text check (rejection in ('not_submitted','unauthenticated'));

create table electroshop_private.shipping_attempt_archive (
  operation uuid primary key,
  order_id uuid not null references electroshop_private.orders(id),
  rate_id uuid not null,
  attempt jsonb not null,
  resolved_by uuid not null,
  resolved_at timestamptz not null default clock_timestamp()
);
alter table electroshop_private.shipping_attempt_archive enable row level security;
revoke all on electroshop_private.shipping_attempt_archive from public,anon,authenticated,service_role;

alter function public.commercial_shipping_provider(uuid,text,text,uuid,jsonb) set schema electroshop_private;
revoke all on function electroshop_private.commercial_shipping_provider(uuid,text,text,uuid,jsonb) from public,anon,authenticated,service_role;

create function public.commercial_shipping_provider(p_actor uuid,p_reference text,p_action text,p_operation uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target electroshop_private.orders; a electroshop_private.shipping_attempts; result jsonb; selected uuid;
begin
  if p_action not in ('details','claim','failed','release','select_rate','complete','refresh') then
    return electroshop_private.commercial_shipping_provider(p_actor,p_reference,p_action,p_operation,p_data);
  end if;
  perform electroshop_private.assert_commercial_admin(p_actor);
  select * into strict target from electroshop_private.orders where reference=p_reference for update;
  select * into a from electroshop_private.shipping_attempts where order_id=target.id;
  if p_action='refresh' then return electroshop_private.apply_provider_tracking(target.id,p_data,p_actor); end if;
  if p_action='release' then
    perform electroshop_private.assert_fulfillment_eligible(target);
    if a.rejection is null or a.operation is distinct from p_operation or a.status<>'review' or a.shipment_id is not null or target.fulfillment_state<>'ready_for_dispatch'
      or exists(select 1 from electroshop_private.shipments where order_id=target.id) then raise check_violation; end if;
    select rate_id into strict selected from electroshop_private.shipping_orders where order_id=target.id;
    insert into electroshop_private.shipping_attempt_archive(operation,order_id,rate_id,attempt,resolved_by)
      values(a.operation,target.id,selected,to_jsonb(a),p_actor);
    delete from electroshop_private.shipping_attempts where order_id=target.id;
    update electroshop_private.shipping_orders set rate_expires_at=clock_timestamp() where order_id=target.id;
    insert into electroshop_private.commercial_audit(order_id,actor,action,detail)
      values(target.id,p_actor,'shipping_attempt_released',jsonb_build_object('operation',a.operation,'evidence',a.rejection,'rate',selected));
    return '{"status":"released"}'::jsonb;
  end if;
  if (p_action in ('claim','complete') and exists(select 1 from electroshop_private.shipping_attempt_archive where operation=p_operation))
    or (p_action='select_rate' and exists(select 1 from electroshop_private.shipping_attempt_archive where rate_id=(p_data->>'id')::uuid)) then
    raise unique_violation;
  end if;
  result:=electroshop_private.commercial_shipping_provider(p_actor,p_reference,p_action,p_operation,p_data);
  if p_action='failed' and a.status='requested' and p_data->>'rejection' in ('not_submitted','unauthenticated') then
    update electroshop_private.shipping_attempts set rejection=p_data->>'rejection' where order_id=target.id and operation=p_operation;
    insert into electroshop_private.commercial_audit(order_id,actor,action,detail)
      values(target.id,p_actor,'shipping_attempt_rejected',jsonb_build_object('operation',a.operation,'evidence',p_data->>'rejection'));
    return '{"status":"rejected"}'::jsonb;
  end if;
  if p_action='details' and result is not null then
    return result||jsonb_build_object('rejection',a.rejection,'rejected_operation',case when a.rejection is not null then a.operation end,
      'rate_expired',exists(select 1 from electroshop_private.shipping_orders
      where order_id=target.id and rate_expires_at<=clock_timestamp()));
  end if;
  return result;
end $$;
revoke all on function public.commercial_shipping_provider(uuid,text,text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.commercial_shipping_provider(uuid,text,text,uuid,jsonb) to service_role;

alter table electroshop_private.policy_versions add column published_sha256 text check (published_sha256 ~ '^[a-f0-9]{64}$');
alter table electroshop_private.policy_versions add column requires_reversion boolean not null default false;
update electroshop_private.policy_versions set requires_reversion=true where not fixture;
alter table electroshop_private.order_policy_acceptance add column published_digests jsonb;
alter table electroshop_private.shipping_orders add column checkout_packing jsonb
  check (jsonb_typeof(checkout_packing)='object' and octet_length(checkout_packing::text)<1000);

alter function public.checkout_policy_attempt(text,uuid,jsonb,jsonb,bigint,text,text,jsonb,jsonb,boolean) set schema electroshop_private;
revoke all on function electroshop_private.checkout_policy_attempt(text,uuid,jsonb,jsonb,bigint,text,text,jsonb,jsonb,boolean) from public,anon,authenticated,service_role;
create function public.checkout_policy_attempt(p_token text,p_key uuid,p_request jsonb,p_config jsonb,p_total bigint,
  p_payment_provider text,p_environment text,p_quote jsonb,p_policy jsonb,p_whatsapp boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v text; hash text; receipt jsonb; wanted jsonb:=p_policy->'published_digests'; already_accepted boolean;
begin
  if (p_environment<>'local' or wanted is not null) and jsonb_typeof(wanted) is distinct from 'object' then raise check_violation; end if;
  perform pg_advisory_xact_lock(hashtextextended('checkout-policy:'||p_key::text,0));
  select exists(select 1 from electroshop_private.order_policy_acceptance a join electroshop_private.orders o
    on o.id=a.order_id where o.idempotency_key=p_key) into already_accepted;
  receipt:=electroshop_private.checkout_policy_attempt(p_token,p_key,p_request,p_config,p_total,p_payment_provider,p_environment,p_quote,p_policy,p_whatsapp);
  if wanted is null then return receipt; end if;
  foreach v in array array['privacidad','terminos','envios','devoluciones','cancelaciones','garantias','contacto'] loop
    hash:=wanted->>v;
    if coalesce(hash,'') !~ '^[a-f0-9]{64}$' then raise check_violation; end if;
    update electroshop_private.policy_versions set published_sha256=hash where document=v and version=p_policy->'versions'->>v
      and fixture=(p_environment='local') and not requires_reversion and (published_sha256 is null or published_sha256=hash);
    if not found then raise unique_violation; end if;
  end loop;
  update electroshop_private.order_policy_acceptance a set published_digests=wanted from electroshop_private.orders o
    where a.order_id=o.id and o.reference=receipt#>>'{order,reference}'
      and (a.published_digests=wanted or (not already_accepted and a.published_digests is null));
  if not found and p_environment<>'local' then raise unique_violation; end if;
  if p_quote->>'fingerprint' is not null and not already_accepted then
    update electroshop_private.shipping_orders s set checkout_packing=jsonb_strip_nulls(jsonb_build_object(
      'cart_address_fingerprint',p_quote->>'fingerprint','box',p_quote->'box','profile',p_quote->'profile',
      'environment',p_environment,'expires',p_quote->'expires','rate',p_quote->>'id'))
      from electroshop_private.orders o where o.id=s.order_id and o.reference=receipt#>>'{order,reference}' and s.checkout_packing is null;
  end if;
  return receipt;
end $$;
revoke all on function public.checkout_policy_attempt(text,uuid,jsonb,jsonb,bigint,text,text,jsonb,jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.checkout_policy_attempt(text,uuid,jsonb,jsonb,bigint,text,text,jsonb,jsonb,boolean) to service_role;

create table electroshop_private.tracking_recovery (
  id uuid primary key,
  order_id uuid not null references electroshop_private.orders(id),
  order_epoch bytea not null,
  recovery_hash bytea not null unique,
  view_hash bytea unique,
  sealed text,
  expires_at timestamptz not null,
  redeemed_at timestamptz,
  view_expires_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);
create index tracking_recovery_order on electroshop_private.tracking_recovery(order_id,created_at desc);
create index tracking_recovery_delivery on electroshop_private.tracking_recovery(expires_at,id) where sealed is not null;
alter table electroshop_private.tracking_recovery enable row level security;
revoke all on electroshop_private.tracking_recovery from public,anon,authenticated,service_role;

create function electroshop_private.revoke_tracking_recovery()
returns trigger language plpgsql set search_path='' as $$
begin
  delete from electroshop_private.tracking_recovery where order_id=new.id;
  return new;
end $$;
revoke all on function electroshop_private.revoke_tracking_recovery() from public,anon,authenticated,service_role;
create trigger revoke_tracking_recovery after update of tracking_hash,personal_data_erased_at on electroshop_private.orders
for each row when (old.tracking_hash is distinct from new.tracking_hash
  or old.personal_data_erased_at is distinct from new.personal_data_erased_at)
execute function electroshop_private.revoke_tracking_recovery();

create function public.tracking_recovery_issue(p_id uuid,p_reference text,p_email text,p_hash text,p_sealed text,p_minutes integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare target electroshop_private.orders;
begin
  if p_id is null or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_sealed is null or p_sealed !~ '^[a-f0-9]{180,250}$'
    or p_minutes is null or p_minutes not between 5 and 30 then raise check_violation; end if;
  select o.* into target from electroshop_private.orders o join electroshop_private.order_contacts c on c.order_id=o.id
    where o.reference=p_reference and lower(c.email)=p_email and o.personal_data_erased_at is null for update of o;
  if not found or exists(select 1 from electroshop_private.tracking_recovery where order_id=target.id
    and created_at>clock_timestamp()-interval '2 minutes') then return true; end if;
  insert into electroshop_private.tracking_recovery(id,order_id,order_epoch,recovery_hash,sealed,expires_at)
    values(p_id,target.id,target.tracking_hash,decode(p_hash,'hex'),p_sealed,clock_timestamp()+make_interval(mins=>p_minutes));
  return true;
end $$;

create function public.tracking_recovery_mail_claim()
returns jsonb language plpgsql security definer set search_path='' as $$
declare job_id uuid; result jsonb;
begin
  delete from electroshop_private.tracking_recovery where id in (select id from electroshop_private.tracking_recovery
    where coalesce(view_expires_at,expires_at)<=clock_timestamp() order by expires_at limit 25 for update skip locked);
  select r.id,jsonb_build_object('id',r.id,'sealed',r.sealed,'recipient',c.email) into job_id,result from electroshop_private.tracking_recovery r
    join electroshop_private.orders o on o.id=r.order_id join electroshop_private.order_contacts c on c.order_id=o.id
    where r.sealed is not null and r.expires_at>clock_timestamp()+interval '15 seconds' and r.order_epoch=o.tracking_hash
      and o.personal_data_erased_at is null order by r.expires_at,r.id limit 1 for update of r skip locked;
  if not found then return null; end if;
  -- Claim consumes the encrypted delivery payload. A worker interruption can require a new request.
  update electroshop_private.tracking_recovery set sealed=null where id=job_id;
  return result;
end $$;

create function public.tracking_recovery_redeem(p_hash text,p_view_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if coalesce(p_hash,'') !~ '^[a-f0-9]{64}$' or coalesce(p_view_hash,'') !~ '^[a-f0-9]{64}$' then raise check_violation; end if;
  update electroshop_private.tracking_recovery r set sealed=null,view_hash=decode(p_view_hash,'hex'),redeemed_at=clock_timestamp(),
    view_expires_at=clock_timestamp()+interval '7 days'
    from electroshop_private.orders o where r.order_id=o.id and r.recovery_hash=decode(p_hash,'hex')
      and r.order_epoch=o.tracking_hash and o.personal_data_erased_at is null and r.redeemed_at is null and r.expires_at>clock_timestamp();
  return found;
end $$;

alter function public.commercial_guest(text,text,uuid,jsonb,jsonb) set schema electroshop_private;
revoke all on function electroshop_private.commercial_guest(text,text,uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
create function public.commercial_guest(p_action text,p_token text,p_key uuid,p_request jsonb,p_config jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target electroshop_private.orders;
begin
  return electroshop_private.commercial_guest(p_action,p_token,p_key,p_request,p_config);
exception when no_data_found then
  if p_action is distinct from 'get' or coalesce(p_token,'') !~ '^[a-f0-9]{64}$' then raise; end if;
  select o.* into target from electroshop_private.orders o join electroshop_private.tracking_recovery r on r.order_id=o.id
    where r.view_hash=sha256(convert_to(p_token,'UTF8')) and r.view_expires_at>clock_timestamp() and r.order_epoch=o.tracking_hash
      and o.personal_data_erased_at is null;
  if not found then raise; end if;
  return electroshop_private.guest_snapshot(target)||'{"resume_allowed":false}'::jsonb;
end $$;
revoke all on function public.commercial_guest(text,text,uuid,jsonb,jsonb),public.tracking_recovery_issue(uuid,text,text,text,text,integer),
  public.tracking_recovery_mail_claim(),public.tracking_recovery_redeem(text,text) from public,anon,authenticated,service_role;
grant execute on function public.commercial_guest(text,text,uuid,jsonb,jsonb),public.tracking_recovery_issue(uuid,text,text,text,text,integer),
  public.tracking_recovery_mail_claim(),public.tracking_recovery_redeem(text,text) to service_role;

alter table electroshop_private.shipments
  add column tracking_next_at timestamptz not null default clock_timestamp(),
  add column tracking_lease uuid,
  add column tracking_lease_until timestamptz,
  add column tracking_failures integer not null default 0;
create index shipment_tracking_due on electroshop_private.shipments(tracking_next_at,order_id)
  where status in ('ready','dispatched','in_transit','out_for_delivery','exception');

create table electroshop_private.shipping_tracking_gate (
  environment text primary key,
  available_at timestamptz not null default '-infinity',
  operation uuid
);
insert into electroshop_private.shipping_tracking_gate(environment) values('local'),('test'),('live');
alter table electroshop_private.shipping_tracking_gate enable row level security;
revoke all on electroshop_private.shipping_tracking_gate from public,anon,authenticated,service_role;

create function electroshop_private.apply_provider_tracking(p_order uuid,p_data jsonb,p_actor uuid)
returns jsonb language plpgsql set search_path='' as $$
declare s electroshop_private.shipments; a electroshop_private.shipping_attempts;
  observed timestamptz:=(p_data->>'observed')::timestamptz; incoming text:=p_data->>'status';
  tracking text:=p_data->>'tracking'; changed boolean; has_label boolean:=coalesce((p_data->>'label_available')::boolean,false);
begin
  perform 1 from electroshop_private.orders where id=p_order for update;
  select * into strict s from electroshop_private.shipments where order_id=p_order for update;
  select * into strict a from electroshop_private.shipping_attempts where order_id=p_order;
  if octet_length(p_data::text)>2048 or a.status<>'recorded' or a.shipment_id is null
    or a.shipment_id is distinct from (p_data->>'id')::uuid
    or (tracking is not null and coalesce(s.tracking_number,a.evidence_tracking,tracking)<>tracking) then raise check_violation; end if;
  if observed is not null and observed<=clock_timestamp()+interval '5 minutes'
    and (s.provider_observed_at is null or observed>s.provider_observed_at)
    and ((incoming=s.status and s.status in ('in_transit','out_for_delivery','exception'))
      or (incoming='in_transit' and s.status in ('dispatched','exception'))
      or (incoming='out_for_delivery' and s.status in ('dispatched','in_transit','exception'))
      or (incoming in ('delivered','returned') and s.status in ('dispatched','in_transit','out_for_delivery','exception'))
      or (incoming='exception' and s.status in ('dispatched','in_transit','out_for_delivery'))) then
    changed:=incoming<>s.status;
    update electroshop_private.shipments set status=incoming,provider_observed_at=observed,
      delivered_at=case when incoming='delivered' then observed else delivered_at end,updated_at=clock_timestamp() where order_id=p_order;
    if changed and incoming='delivered' then
      update electroshop_private.orders set fulfillment_state='delivered',updated_at=clock_timestamp()
        where id=p_order and fulfillment_state='shipped';
    end if;
    if changed then
      insert into electroshop_private.commercial_audit(order_id,actor,action,detail)
        values(p_order,p_actor,'shipping_tracking_refresh',jsonb_build_object('status',incoming,'observed_at',observed));
    end if;
    s.status:=incoming;
  end if;
  if (s.tracking_number is null and tracking is not null) or (has_label and not s.label_available) then
    update electroshop_private.shipments set tracking_number=coalesce(tracking,s.tracking_number),label_available=has_label or s.label_available,
      carrier=case when tracking is not null then (select carrier_name from electroshop_private.shipping_orders where order_id=p_order) else carrier end,
      updated_at=clock_timestamp() where order_id=p_order;
  end if;
  return jsonb_build_object('status',s.status);
end $$;

create function public.shipping_tracking_job(p_action text,p_environment text,p_operation uuid,p_order uuid,p_data jsonb,p_delay integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare job uuid; provider_id uuid; provider_gate electroshop_private.shipping_tracking_gate;
begin
  if p_operation is null or p_action is null or p_action not in ('claim','complete','retry')
    or p_environment is null or p_environment not in ('local','test','live') then raise check_violation; end if;
  select * into provider_gate from electroshop_private.shipping_tracking_gate
    where environment=p_environment for update skip locked;
  if not found then return case when p_action='claim' then null else '{"updated":false}'::jsonb end; end if;
  if p_action='claim' then
    if provider_gate.available_at>clock_timestamp() then return null; end if;
    select s.order_id,a.shipment_id into job,provider_id from electroshop_private.shipments s
      join electroshop_private.shipping_attempts a on a.order_id=s.order_id
      join electroshop_private.shipping_orders q on q.order_id=s.order_id
      where s.status in ('ready','dispatched','in_transit','out_for_delivery','exception')
        and s.tracking_next_at<=clock_timestamp() and coalesce(s.tracking_lease_until,'-infinity')<=clock_timestamp()
        and a.status='recorded' and a.shipment_id is not null and q.environment=p_environment
      order by s.tracking_next_at,s.order_id limit 1 for update of s skip locked;
    if not found then return null; end if;
    update electroshop_private.shipping_tracking_gate set operation=p_operation,available_at=clock_timestamp()+interval '1 minute'
      where environment=p_environment;
    update electroshop_private.shipments set tracking_lease=p_operation,tracking_lease_until=clock_timestamp()+interval '1 minute' where order_id=job;
    return jsonb_build_object('order_id',job,'provider_id',provider_id);
  end if;
  if provider_gate.operation is distinct from p_operation then return '{"updated":false}'::jsonb; end if;
  perform 1 from electroshop_private.orders where id=p_order for update;
  perform 1 from electroshop_private.shipments s join electroshop_private.shipping_orders q on q.order_id=s.order_id
    where s.order_id=p_order and s.tracking_lease=p_operation and s.tracking_lease_until>clock_timestamp() and q.environment=p_environment for update of s;
  if not found then return '{"updated":false}'::jsonb; end if;
  if p_action='complete' then perform electroshop_private.apply_provider_tracking(p_order,p_data,null); end if;
  update electroshop_private.shipments set tracking_lease=null,tracking_lease_until=null,
    tracking_failures=case when p_action='retry' then least(tracking_failures+1,8) else 0 end,
    tracking_next_at=clock_timestamp()+make_interval(secs=>case when p_action='retry' then
      greatest(least(coalesce(p_delay,0),21600),least(900*(1 << tracking_failures),21600)) else 900 end) where order_id=p_order;
  update electroshop_private.shipping_tracking_gate set operation=null,available_at=clock_timestamp()+
    make_interval(secs=>case when p_action='retry' and p_delay is not null then greatest(2,least(p_delay,21600)) else 2 end)
    where environment=p_environment;
  return '{"updated":true}'::jsonb;
end $$;
revoke all on function electroshop_private.apply_provider_tracking(uuid,jsonb,uuid),public.shipping_tracking_job(text,text,uuid,uuid,jsonb,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.shipping_tracking_job(text,text,uuid,uuid,jsonb,integer) to service_role;

create table electroshop_private.catalog_refresh_state (
  singleton boolean primary key default true check (singleton),
  submitted_hash bytea,
  pending_hash bytea,
  attempted_at timestamptz,
  operation uuid,
  last_result text
);
insert into electroshop_private.catalog_refresh_state(singleton) values(true);
alter table electroshop_private.catalog_refresh_state enable row level security;
revoke all on electroshop_private.catalog_refresh_state from public,anon,authenticated,service_role;

create function public.catalog_refresh_job(p_action text,p_operation uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare job electroshop_private.catalog_refresh_state; fingerprint bytea; eligible bigint;
begin
  if p_action is null or p_action not in ('claim','submitted','failed') or p_operation is null then raise check_violation; end if;
  select * into strict job from electroshop_private.catalog_refresh_state where singleton for update;
  if p_action<>'claim' then
    if job.operation is distinct from p_operation then return '{"state":"stale"}'::jsonb; end if;
    update electroshop_private.catalog_refresh_state set submitted_hash=case when p_action='submitted' then pending_hash else submitted_hash end,
      pending_hash=null,operation=null,last_result=p_action where singleton;
    return jsonb_build_object('state',p_action);
  end if;
  if job.attempted_at>clock_timestamp()-interval '15 minutes' then
    return jsonb_build_object('state','cooldown','last_result',job.last_result);
  end if;
  select count(*),sha256(convert_to(coalesce(jsonb_agg(jsonb_build_array(
    p.sku,p.name,p.description,p.price_cents,p.currency,p.brand,p.manufacturer_model,c.id,c.name,c.description,
    (select jsonb_agg(to_jsonb(spec)-'product_id' order by spec.position) from public.product_specifications spec where spec.product_id=p.id),
    (select jsonb_agg(to_jsonb(media)-'bytes'-'asset_id'-'product_id' order by media.position) from public.product_media media where media.product_id=p.id)
    ) order by p.sku),'[]'::jsonb)::text,'UTF8')) into eligible,fingerprint
    from public.products p join public.categories c on c.id=p.category_id
    where p.is_active and c.is_active and p.catalog_status='verified' and p.price_cents>0
      and (select media.public_id from public.product_media media where media.product_id=p.id order by media.position limit 1) like 'electroshop/production/%';
  if job.submitted_hash=fingerprint or (eligible=0 and job.submitted_hash is null and job.attempted_at is null) then
    return jsonb_build_object('state','unchanged','last_result',job.last_result);
  end if;
  update electroshop_private.catalog_refresh_state set pending_hash=fingerprint,attempted_at=clock_timestamp(),
    operation=p_operation,last_result='pending' where singleton;
  return '{"state":"claimed"}'::jsonb;
end $$;
revoke all on function public.catalog_refresh_job(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.catalog_refresh_job(text,uuid) to service_role;

commit;
