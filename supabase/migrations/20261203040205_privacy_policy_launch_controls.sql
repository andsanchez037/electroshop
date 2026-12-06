begin;

alter table electroshop_private.orders add column personal_data_erased_at timestamptz;

create table electroshop_private.policy_versions (
  document text not null check (document in ('privacidad','terminos','envios','devoluciones','cancelaciones','garantias','contacto')),
  version text not null check (version ~ '^[A-Za-z0-9._-]{1,64}$'),
  fixture boolean not null,
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  primary key (document,version,fixture)
);
create table electroshop_private.order_policy_acceptance (
  order_id uuid primary key references electroshop_private.orders(id),
  versions jsonb not null check (jsonb_typeof(versions)='object'),
  fixture boolean not null,
  accepted_at timestamptz not null default clock_timestamp(),
  privacy_acknowledged boolean not null check (privacy_acknowledged),
  terms_accepted boolean not null check (terms_accepted),
  marketing_opt_in boolean not null default false,
  marketing_revoked_at timestamptz
);
create table electroshop_private.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references electroshop_private.orders(id),
  kind text not null check (kind in ('access','rectification','cancellation','opposition','retention')),
  status text not null default 'received' check (status in ('received','identity_verified','completed','rejected')),
  received_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  created_by uuid not null,
  verified_by uuid,
  completed_by uuid,
  outcome text check (outcome in ('responded','declined','contact_erased'))
);
create index privacy_requests_order on electroshop_private.privacy_requests(order_id,received_at desc);
create table electroshop_private.launch_verifications (
  area text primary key check (area in ('catalog','prices','inventory','photos','payment','shipping','notifications','identity','support','policies','privacy','domain','operations')),
  evidence_reference text not null check (evidence_reference ~ '^[A-Za-z0-9._-]{1,100}$'),
  observed_at timestamptz not null,
  expires_at timestamptz not null check (expires_at>observed_at)
);
do $$
declare table_name text;
begin
  foreach table_name in array array['policy_versions','order_policy_acceptance','privacy_requests','launch_verifications'] loop
    execute format('alter table electroshop_private.%I enable row level security',table_name);
    execute format('revoke all on electroshop_private.%I from public,anon,authenticated,service_role',table_name);
  end loop;
end $$;

create function public.checkout_policy_attempt(p_token text,p_key uuid,p_request jsonb,p_config jsonb,p_total bigint,
  p_payment_provider text,p_environment text,p_quote jsonb,p_policy jsonb,p_whatsapp boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare response jsonb; document_name text; identifier text; revision text; target uuid; stored electroshop_private.order_policy_acceptance;
  is_fixture boolean:=(p_policy->>'fixture')::boolean; terms boolean:=(p_policy->>'terms')::boolean;
  notice boolean:=(p_policy->>'privacy')::boolean; marketing boolean:=coalesce((p_policy->>'marketing')::boolean,false);
begin
  if terms is distinct from true or notice is distinct from true or is_fixture is null or is_fixture<>(p_environment='local')
    or jsonb_typeof(p_policy->'versions') is distinct from 'object' or octet_length(p_policy::text)>2500 then raise check_violation; end if;
  foreach document_name in array array['privacidad','terminos','envios','devoluciones','cancelaciones','garantias','contacto'] loop
    identifier:=p_policy->'versions'->>document_name;
    revision:=p_policy->'digests'->>document_name;
    if coalesce(identifier,'') !~ '^[A-Za-z0-9._-]{1,64}$' or coalesce(revision,'') !~ '^[a-f0-9]{64}$' then raise check_violation; end if;
    insert into electroshop_private.policy_versions(document,version,fixture,sha256) values(document_name,identifier,is_fixture,revision) on conflict do nothing;
    if not found and not exists (select 1 from electroshop_private.policy_versions v where v.document=document_name and v.version=identifier
      and v.sha256=revision and v.fixture=is_fixture) then raise unique_violation; end if;
  end loop;
  p_request:=p_request||jsonb_build_object('policy_versions',p_policy->'versions','marketing_opt_in',marketing);
  if p_whatsapp is true then
    response:=public.checkout_notification_attempt(p_token,p_key,p_request,p_config,p_total,p_payment_provider,p_environment,p_quote);
  elsif p_quote is not null then
    response:=public.checkout_shipping_claim(p_token,p_key,p_request,p_config,p_total,p_payment_provider,p_environment,p_quote);
  else
    response:=public.checkout_pro_attempt('claim',p_token,p_key,p_request,p_config,p_total,p_payment_provider,p_environment,null,null);
  end if;
  select id into strict target from electroshop_private.orders where reference=response#>>'{order,reference}';
  insert into electroshop_private.order_policy_acceptance(order_id,versions,fixture,privacy_acknowledged,terms_accepted,marketing_opt_in)
    values(target,p_policy->'versions',is_fixture,notice,terms,marketing) on conflict do nothing;
  if not found then
    select * into strict stored from electroshop_private.order_policy_acceptance where order_id=target;
    if stored.versions is distinct from p_policy->'versions' or stored.fixture<>is_fixture or stored.marketing_opt_in<>marketing then raise unique_violation; end if;
  end if;
  return response;
end $$;

create function public.commercial_launch_readiness(p_actor uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare stats jsonb;
begin
  perform electroshop_private.assert_commercial_admin(p_actor);
  select jsonb_build_object('verified',count(*) filter(where p.catalog_status='verified'),'reference',count(*) filter(where p.catalog_status='reference'),
    'prices',count(*) filter(where p.catalog_status='verified' and p.price_cents>0),
    'inventory',count(*) filter(where p.catalog_status='verified' and i.product_id is not null),
    'photos',count(*) filter(where p.catalog_status='verified' and exists(select 1 from public.product_media m where m.product_id=p.id)))
    into stats from public.products p left join electroshop_private.inventory i on i.product_id=p.id where p.is_active;
  return stats||jsonb_build_object('local',jsonb_build_object(
    'payment',exists(select 1 from electroshop_private.payments where provider='mock' and status='approved'),
    'shipping',exists(select 1 from electroshop_private.shipping_attempts a join electroshop_private.shipping_orders s using(order_id) where s.provider='mock' and a.status='recorded'),
    'notifications',exists(select 1 from electroshop_private.notification_outbox where provider='mock' and status in ('accepted','delivered')),
    'policies',exists(select 1 from electroshop_private.order_policy_acceptance where fixture)),
    'external',coalesce((select jsonb_object_agg(area,true) from electroshop_private.launch_verifications where observed_at<=clock_timestamp() and expires_at>clock_timestamp()),'{}'::jsonb));
end $$;

create function public.commercial_privacy(p_actor uuid,p_action text,p_data jsonb,p_retention_days integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target electroshop_private.orders; request electroshop_private.privacy_requests; wanted text:=p_data->>'reference';
  reason text:=p_data->>'kind'; offset_value integer:=coalesce((p_data->>'offset')::integer,0); result jsonb;
begin
  perform electroshop_private.assert_commercial_admin(p_actor);
  if (wanted is not null and wanted !~ '^ES-[A-F0-9]{16}$') or offset_value not between 0 and 20000 then raise check_violation; end if;
  if p_action='list' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.received_at desc,r.id),'[]'::jsonb) into result from (
      select p.id,o.reference,p.kind,p.status,p.outcome,p.received_at,p.updated_at from electroshop_private.privacy_requests p
      join electroshop_private.orders o on o.id=p.order_id where wanted is null or o.reference=wanted
      order by p.received_at desc,p.id offset offset_value limit 21) r;
    return result;
  end if;
  if p_action='receive' then
    if wanted is null or reason is null or reason not in ('access','rectification','cancellation','opposition','retention') then raise check_violation; end if;
    select * into strict target from electroshop_private.orders where reference=wanted for update;
    insert into electroshop_private.privacy_requests(order_id,kind,created_by) values(target.id,reason,p_actor) returning * into request;
    return jsonb_build_object('id',request.id,'status',request.status);
  end if;
  select * into strict request from electroshop_private.privacy_requests where id=(p_data->>'id')::uuid for update;
  if p_action='verify' and request.status='received' then
    update electroshop_private.privacy_requests set status='identity_verified',verified_by=p_actor,updated_at=clock_timestamp()
      where id=request.id returning * into request;
  elsif p_action='decline' and request.status in ('received','identity_verified') then
    update electroshop_private.privacy_requests set status='rejected',outcome='declined',completed_by=p_actor,updated_at=clock_timestamp()
      where id=request.id returning * into request;
  elsif p_action in ('resolve','erase','revoke_optional') and request.status='identity_verified' then
    select * into strict target from electroshop_private.orders where id=request.order_id for update;
    if p_action in ('erase','revoke_optional') then
      update electroshop_private.notification_consent set revoked_at=coalesce(revoked_at,clock_timestamp()) where order_id=target.id;
      update electroshop_private.order_policy_acceptance set marketing_revoked_at=coalesce(marketing_revoked_at,clock_timestamp())
        where order_id=target.id and marketing_opt_in;
    end if;
    if p_action='erase' then
      if request.kind not in ('cancellation','retention') or p_retention_days is null or p_retention_days not between 1 and 36500
        or target.fulfillment_state not in ('delivered','cancelled') or target.updated_at>clock_timestamp()-make_interval(days=>p_retention_days)
        or target.payment_state in ('disputed','charged_back','in_process','unknown')
        or exists(select 1 from electroshop_private.payment_exceptions where order_id=target.id and resolved_at is null)
        or exists(select 1 from electroshop_private.shipping_attempts where order_id=target.id and status in ('requested','review','financial_hold'))
        or exists(select 1 from electroshop_private.reservations where order_id=target.id and status='held')
        then raise check_violation; end if;
      perform id from electroshop_private.notification_outbox where order_id=target.id for update;
      if exists(select 1 from electroshop_private.notification_outbox where order_id=target.id and status in ('processing','ambiguous')) then raise check_violation; end if;
      update electroshop_private.notification_outbox set status='failed',failure='recipient_unavailable',processed_at=clock_timestamp()
        where order_id=target.id and (status='queued' or (status='failed' and provider_id is null));
      update electroshop_private.order_contacts set customer_name='Datos retirados',email='redacted+'||target.id||'@example.invalid',phone=null where order_id=target.id;
      delete from electroshop_private.order_addresses where order_id=target.id;
      update electroshop_private.orders set personal_data_erased_at=clock_timestamp(),
        tracking_hash=sha256(convert_to(gen_random_uuid()::text||gen_random_uuid()::text,'UTF8')) where id=target.id;
    end if;
    update electroshop_private.privacy_requests set status='completed',completed_by=p_actor,updated_at=clock_timestamp(),
      outcome=case when p_action='erase' then 'contact_erased' else 'responded' end where id=request.id returning * into request;
  else raise check_violation;
  end if;
  insert into electroshop_private.commercial_audit(order_id,actor,action,detail)
    values(request.order_id,p_actor,'privacy_'||p_action,jsonb_build_object('request_id',request.id,'status',request.status));
  return jsonb_build_object('id',request.id,'status',request.status);
end $$;

create function electroshop_private.skip_erased_notifications()
returns trigger language plpgsql set search_path='' as $$
begin
  if exists(select 1 from electroshop_private.orders where id=new.order_id and personal_data_erased_at is not null) then return null; end if;
  return new;
end $$;
revoke all on function electroshop_private.skip_erased_notifications() from public,anon,authenticated,service_role;
create trigger skip_erased_recipient before insert on electroshop_private.notification_outbox
for each row execute function electroshop_private.skip_erased_notifications();

revoke all on function public.checkout_policy_attempt(text,uuid,jsonb,jsonb,bigint,text,text,jsonb,jsonb,boolean),
  public.commercial_launch_readiness(uuid),public.commercial_privacy(uuid,text,jsonb,integer) from public,anon,authenticated,service_role;
grant execute on function public.checkout_policy_attempt(text,uuid,jsonb,jsonb,bigint,text,text,jsonb,jsonb,boolean),
  public.commercial_launch_readiness(uuid),public.commercial_privacy(uuid,text,jsonb,integer) to service_role;
commit;
