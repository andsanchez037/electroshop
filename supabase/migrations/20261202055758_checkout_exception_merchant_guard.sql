begin;

-- Existing exceptions keep their order. A null merchant order means the canonical
-- merchant order was not retained when that row was created.
alter table electroshop_private.payment_exceptions
  add column merchant_order_id text check (merchant_order_id ~ '^[0-9]{1,20}$');

create or replace function public.checkout_pro_verified_observation(p_environment text,p_provider text,p_event text,p_payment text,
  p_reference text,p_merchant_reference text,p_preference text,p_merchant_order text,p_status text,p_cents bigint,p_refunded bigint,p_currency text,
  p_observed timestamptz,p_expected_reference text)
returns text language plpgsql security definer set search_path='' as $$
declare anchor uuid; preference_order uuid; target electroshop_private.orders%rowtype;
  exception_orders uuid[]; expected_merchant_order text; previous electroshop_private.payments%rowtype; issue text; event_payment text; outcome text;
begin
  if not coalesce((p_provider='mock' and p_environment='local') or (p_provider='mercadopago' and p_environment in ('test','live')),false)
    or coalesce(p_payment,'') !~ '^[0-9]{1,20}$' or coalesce(length(p_event),0) not between 1 and 150 or p_observed is null
  then raise check_violation; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_provider||':'||p_payment,1390));
  select provider_id into event_payment from electroshop_private.payment_events where provider=p_provider and event_id=p_event;
  if found then
    if event_payment<>p_payment then raise unique_violation; end if;
    return 'duplicate';
  end if;

  select a.order_id into preference_order from electroshop_private.payment_attempts a
    where a.preference_id=p_preference and a.provider=p_provider and a.environment=p_environment and a.state='ready';
  select p.* into previous from electroshop_private.payments p join electroshop_private.payment_attempts a
    on a.order_id=p.order_id and a.provider=p.provider and a.environment=p_environment
    where p.provider=p_provider and p.provider_id=p_payment;
  -- The same payment lock protects both paths that establish an order association.
  select array_agg(distinct e.order_id order by e.order_id) into exception_orders
    from electroshop_private.payment_exceptions e join electroshop_private.payment_attempts a
      on a.order_id=e.order_id and a.provider=e.provider and a.environment=p_environment
    where e.provider=p_provider and e.provider_id=p_payment;
  anchor:=coalesce(previous.order_id,exception_orders[1],preference_order);
  if anchor is null then return 'unassociated'; end if;
  select * into strict target from electroshop_private.orders where id=anchor for update;
  if p_expected_reference is not null and p_expected_reference<>target.reference then return 'unassociated'; end if;

  select coalesce(previous.merchant_order_id,min(merchant_order_id)) into expected_merchant_order
    from electroshop_private.payment_exceptions
    where order_id=anchor and provider=p_provider and provider_id=p_payment;

  issue:=case
    when previous.order_id is null and cardinality(exception_orders)>1 then 'association_conflict'
    when preference_order is null then case when p_preference is null then 'association_unverified' else 'association_conflict' end
    when anchor<>preference_order or (expected_merchant_order is not null and expected_merchant_order is distinct from p_merchant_order) then 'association_conflict'
    when coalesce(p_merchant_order,'') !~ '^[0-9]{1,20}$' then 'association_unverified'
    when p_reference is distinct from target.reference or p_merchant_reference is distinct from target.reference then 'reference_mismatch'
    when p_currency is distinct from target.currency then 'currency_mismatch'
    when p_cents is distinct from target.total_cents then 'amount_mismatch'
    when p_status is null or p_status not in ('pending','in_process','approved','rejected','cancelled','refunded','partially_refunded','disputed','charged_back','unknown')
      or p_refunded is null or p_refunded not between 0 and p_cents
      or (p_status='refunded' and p_refunded<>p_cents)
      or (p_status='partially_refunded' and p_refunded not between 1 and p_cents-1)
      or (p_status in ('pending','in_process','approved','rejected','cancelled') and p_refunded<>0)
      then 'payment_data_invalid'
  end;

  if issue is null and (previous.order_id is not null or not exists (
    select 1 from electroshop_private.payment_exceptions
      where order_id=anchor and provider=p_provider and provider_id=p_payment and resolved_at is null and observed_at>p_observed
  )) then
    outcome:=electroshop_private.commercial_payment_event(p_provider,p_event,p_payment,target.reference,p_status,p_cents,p_refunded,p_currency,p_observed);
    if outcome='recorded' then
      update electroshop_private.payments set merchant_order_id=p_merchant_order
        where provider=p_provider and provider_id=p_payment and merchant_order_id is null;
      update electroshop_private.payment_exceptions set resolved_at=clock_timestamp()
        where order_id=anchor and provider=p_provider and provider_id=p_payment and resolved_at is null and observed_at<=p_observed;
    end if;
    return outcome;
  end if;

  insert into electroshop_private.payment_events(provider,event_id,provider_id) values(p_provider,p_event,p_payment)
    on conflict do nothing returning provider_id into event_payment;
  if not found then
    select provider_id into strict event_payment from electroshop_private.payment_events where provider=p_provider and event_id=p_event;
    if event_payment<>p_payment then raise unique_violation; end if;
    return 'duplicate';
  end if;

  if issue is null then return 'stale'; end if;

  insert into electroshop_private.payment_exceptions(order_id,provider,provider_id,code,observed_at,resolved_at,merchant_order_id)
    values(anchor,p_provider,p_payment,issue,p_observed,
      case when previous.observed_at>p_observed then clock_timestamp() end,
      case when anchor=preference_order and p_merchant_order ~ '^[0-9]{1,20}$'
        and (expected_merchant_order is null or expected_merchant_order=p_merchant_order)
        then p_merchant_order end)
    on conflict(order_id,provider,provider_id,code) do update set
      observed_at=excluded.observed_at,resolved_at=excluded.resolved_at,
      merchant_order_id=coalesce(payment_exceptions.merchant_order_id,excluded.merchant_order_id)
      where payment_exceptions.observed_at<=excluded.observed_at;
  return 'exception';
end $$;

commit;
