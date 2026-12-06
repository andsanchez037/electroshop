begin;

alter table electroshop_private.shipping_orders add column origin_hash text check (origin_hash ~ '^[a-f0-9]{64}$');

alter function public.checkout_shipping_claim(text,uuid,jsonb,jsonb,bigint,text,text,jsonb) set schema electroshop_private;
revoke all on function electroshop_private.checkout_shipping_claim(text,uuid,jsonb,jsonb,bigint,text,text,jsonb) from public,anon,authenticated,service_role;
create function public.checkout_shipping_claim(p_token text,p_key uuid,p_request jsonb,p_config jsonb,p_total bigint,
  p_payment_provider text,p_environment text,p_quote jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; target uuid; existing text; prior boolean;
begin
  if coalesce(p_quote->>'origin_hash','') !~ '^[a-f0-9]{64}$' then raise check_violation; end if;
  select exists(select 1 from electroshop_private.orders where idempotency_key=p_key) into prior;
  result:=electroshop_private.checkout_shipping_claim(p_token,p_key,p_request,p_config,p_total,p_payment_provider,p_environment,p_quote);
  select id into strict target from electroshop_private.orders where reference=result#>>'{order,reference}';
  select origin_hash into existing from electroshop_private.shipping_orders where order_id=target for update;
  if existing is null and not prior then
    update electroshop_private.shipping_orders set origin_hash=p_quote->>'origin_hash' where order_id=target;
  elsif existing is distinct from p_quote->>'origin_hash' then raise unique_violation;
  end if;
  return result;
end $$;
revoke all on function public.checkout_shipping_claim(text,uuid,jsonb,jsonb,bigint,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.checkout_shipping_claim(text,uuid,jsonb,jsonb,bigint,text,text,jsonb) to service_role;

alter function public.commercial_shipping_provider(uuid,text,text,uuid,jsonb) rename to commercial_shipping_provider_v2;
alter function public.commercial_shipping_provider_v2(uuid,text,text,uuid,jsonb) set schema electroshop_private;
revoke all on function electroshop_private.commercial_shipping_provider_v2(uuid,text,text,uuid,jsonb) from public,anon,authenticated,service_role;
create function public.commercial_shipping_provider(p_actor uuid,p_reference text,p_action text,p_operation uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; target uuid; origin text;
begin
  if p_action in ('details','claim','select_rate') then
    perform electroshop_private.assert_commercial_admin(p_actor);
    select id into strict target from electroshop_private.orders where reference=p_reference for update;
    if p_action<>'details' and coalesce(p_data->>'origin_hash','') !~ '^[a-f0-9]{64}$' then raise check_violation; end if;
    if p_action='claim' then
      select origin_hash into origin from electroshop_private.shipping_orders where order_id=target;
      if origin is distinct from p_data->>'origin_hash' then raise exception 'Requotation required' using errcode='P0101'; end if;
    end if;
  end if;
  result:=electroshop_private.commercial_shipping_provider_v2(p_actor,p_reference,p_action,p_operation,p_data);
  if p_action='details' and result is not null and p_data ? 'origin_hash' then
    select origin_hash into origin from electroshop_private.shipping_orders where order_id=target;
    result:=result||jsonb_build_object('rate_expired',(result->>'rate_expired')::boolean or origin is distinct from p_data->>'origin_hash');
  end if;
  if p_action='select_rate' then
    update electroshop_private.shipping_orders set origin_hash=p_data->>'origin_hash' where order_id=target;
  end if;
  return result;
end $$;
revoke all on function public.commercial_shipping_provider(uuid,text,text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.commercial_shipping_provider(uuid,text,text,uuid,jsonb) to service_role;

create function public.shipping_tracking_manual_gate(p_actor uuid,p_reference text,p_environment text,p_operation uuid,
  p_action text,p_delay integer,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare gate electroshop_private.shipping_tracking_gate; target uuid; result jsonb;
begin
  if p_action is distinct from 'release' then perform electroshop_private.assert_commercial_admin(p_actor); end if;
  if p_environment not in ('local','test','live') or p_operation is null or p_action not in ('claim','complete','release') then raise check_violation; end if;
  select * into gate from electroshop_private.shipping_tracking_gate where environment=p_environment for update skip locked;
  if not found then return 'false'::jsonb; end if;
  if p_action='claim' then
    if gate.available_at>clock_timestamp() then return 'false'::jsonb; end if;
    select o.id into strict target from electroshop_private.orders o join electroshop_private.shipping_orders q on q.order_id=o.id
      join electroshop_private.shipping_attempts a on a.order_id=o.id
      where o.reference=p_reference and q.environment=p_environment and a.status='recorded';
    update electroshop_private.shipping_tracking_gate set operation=p_operation,available_at=clock_timestamp()+interval '1 minute'
      where environment=p_environment;
    return 'true'::jsonb;
  end if;
  if gate.operation is distinct from p_operation or gate.available_at<=clock_timestamp() then return 'false'::jsonb; end if;
  if p_action='complete' then
    select o.id into strict target from electroshop_private.orders o join electroshop_private.shipping_orders q on q.order_id=o.id
      where o.reference=p_reference and q.environment=p_environment;
    result:=electroshop_private.apply_provider_tracking(target,p_data,p_actor);
    return result;
  end if;
  update electroshop_private.shipping_tracking_gate set operation=null,available_at=clock_timestamp()+
    make_interval(secs=>greatest(2,least(coalesce(p_delay,2),21600))) where environment=p_environment;
  return 'true'::jsonb;
end $$;
revoke all on function public.shipping_tracking_manual_gate(uuid,text,text,uuid,text,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.shipping_tracking_manual_gate(uuid,text,text,uuid,text,integer,jsonb) to service_role;
commit;
