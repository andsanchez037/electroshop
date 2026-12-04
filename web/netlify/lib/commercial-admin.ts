import {
  actor, body, Failure, field, handle, integer, jsonResponse, post, rate, record, rpc, string, uuid,
  type Config, type Context, type Env, type Fetch, type Json,
} from './commerce.ts';
import { normalizedObservation, type PaymentRuntime } from './checkout-pro.ts';
import { paymentIdPattern, referencePattern } from './mercado-pago.ts';
import { adminShippingRates, adminShippingSelection, evidencePayload, shippingOrigin, type ShippingClaim, type ShippingRuntime } from './shipping.ts';
import { launchReadiness, retentionDays } from './launch-readiness.ts';
import { ShipmentRejected, ShippingRateLimited } from './shipping-provider.ts';

const reads = new Set(['overview', 'orders', 'detail', 'inventory', 'movements', 'payments', 'customers']);
const writes = new Set(['prepare', 'ready_dispatch', 'cancel', 'flag_review', 'note', 'refund_request', 'reconcile']);
const code = /^[a-z_]{3,30}$/;
const shippingActions = new Set(['read', 'register', 'dispatch', 'in_transit', 'out_for_delivery', 'deliver', 'exception', 'return', 'pickup']);

function shippingInput(action: string, input: Json): Json {
  if (action !== 'register') return {};
  const carrier = field(input.carrier, 80, true);
  const tracking = input.tracking == null || input.tracking === '' ? undefined : string(input.tracking, /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/);
  if (Boolean(carrier) !== Boolean(tracking)) throw new Failure(400, 'invalid_input');
  const dimensions = ['weight_g', 'length_cm', 'width_cm', 'height_cm'];
  if (dimensions.every(key => input[key] == null)) return { carrier, tracking_number: tracking };
  return { carrier, tracking_number: tracking, weight_g: integer(input.weight_g, 1, 100000),
    length_cm: integer(input.length_cm, 1, 300), width_cm: integer(input.width_cm, 1, 300), height_cm: integer(input.height_cm, 1, 300) };
}

function date(value: unknown) {
  const text = string(value, /^\d{4}-\d{2}-\d{2}$/);
  const parsed = new Date(text + 'T00:00:00Z');
  if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== text || text < '2000-01-01' || text > '2100-12-31') {
    throw new Failure(400, 'invalid_input');
  }
  return text;
}

function readParams(action: string, input: Json): Json {
  const params: Json = { offset: input.offset == null ? 0 : integer(input.offset, 0, 20000) };
  if (action === 'detail') return { ...params, reference: string(input.reference, referencePattern) };
  if (action === 'movements') return { ...params, product: string(input.product, uuid) };
  const query = field(input.filter, 254, true);
  if (query) params.filter = action === 'customers' && !query.includes('@') ? query.replace(/[ ().-]/g, '') : query;
  if (input.start) params.start = date(input.start);
  if (input.end) params.end = date(input.end);
  if (input.sort) params.sort = string(input.sort, /^(recent|oldest)$/);
  if (input.payment) params.payment = string(input.payment, code);
  if (input.fulfillment) params.fulfillment = string(input.fulfillment, code);
  return params;
}

export function createCommercialAdminHandler(config: Config | undefined, payment: PaymentRuntime | undefined, fetcher: Fetch = fetch, shipping = payment?.shipping, env: Env = {}) {
  return (request: Request, context: Context = {}) => handle(async () => {
    if (!config) throw new Failure(503, 'commercial_admin_not_configured');
    post(request, config);
    const input = await body(request, 8000);
    const action = string(input.action, code);
    const shippingAction = action === 'shipments' || action.startsWith('shipping_') || action.startsWith('carrier_');
    await rate(config, context, shippingAction ? 'shipping-admin' : 'commercial-admin', shippingAction ? 60 : 90, fetcher);
    const id = await actor(request, config, fetcher);
    if (action === 'launch_readiness') {
      const result = await rpc(config, 'commercial_launch_readiness', { p_actor: id }, fetcher);
      return jsonResponse({ result: launchReadiness(result, env, config, payment, shipping) });
    }
    if (action.startsWith('privacy_')) {
      const task = action.slice('privacy_'.length);
      let data: Json;
      if (task === 'list' || task === 'receive') data = {
        reference: input.reference ? string(input.reference, referencePattern) : null,
        kind: task === 'receive' ? string(input.kind, /^(access|rectification|cancellation|opposition|retention)$/) : null,
        offset: input.offset == null ? 0 : integer(input.offset, 0, 20000),
      };
      else if (['verify', 'decline', 'resolve', 'erase', 'revoke_optional'].includes(task)) data = { id: string(input.id, uuid) };
      else throw new Failure(400, 'invalid_input');
      if (task === 'erase' && input.reviewed !== 'yes') throw new Failure(400, 'invalid_input');
      return jsonResponse({ result: await rpc(config, 'commercial_privacy', {
        p_actor: id, p_action: task, p_data: data, p_retention_days: retentionDays(env),
      }, fetcher) });
    }
    if (action.startsWith('notification_')) {
      const task = action.slice('notification_'.length);
      const params = task === 'list' ? {
        reference: input.reference ? string(input.reference, referencePattern) : null,
        status: input.status ? string(input.status, /^(queued|processing|accepted|delivered|bounced|failed|ambiguous)$/) : null,
        channel: input.channel ? string(input.channel, /^(email|whatsapp)$/) : null,
        offset: input.offset == null ? 0 : integer(input.offset, 0, 20000),
      } : { id: string(input.id, uuid) };
      if (!['list', 'history', 'retry'].includes(task)) throw new Failure(400, 'invalid_input');
      return jsonResponse({ result: await rpc(config, 'notification_admin', { p_actor: id, p_action: task, p_params: params }, fetcher) });
    }
    if (action === 'shipments') return jsonResponse({ result: await rpc(config, 'commercial_shipping_list', {
      p_actor: id, p_filter: field(input.filter, 80, true) ?? null, p_state: input.shipment_state ? string(input.shipment_state, code) : null,
      p_offset: input.offset == null ? 0 : integer(input.offset, 0, 20000),
    }, fetcher) });
    if (action.startsWith('carrier_')) return jsonResponse({ result: await carrierOperation(config, shipping, id, action, input, fetcher) });
    if (action.startsWith('shipping_')) {
      const operation = action.slice('shipping_'.length);
      if (!shippingActions.has(operation)) throw new Failure(400, 'invalid_input');
      return jsonResponse({ result: await rpc(config, 'commercial_shipping_manual', {
        p_actor: id, p_reference: string(input.reference, referencePattern), p_action: operation,
        p_operation: operation === 'read' ? null : string(input.operation, uuid), p_data: shippingInput(operation, input),
      }, fetcher) });
    }
    if (action === 'exceptions') return jsonResponse({
      result: await rpc(config, 'commercial_payment_exceptions', {
        p_actor: id, p_reference: input.reference == null ? null : string(input.reference, referencePattern),
        p_offset: input.offset == null ? 0 : integer(input.offset, 0, 20000),
      }, fetcher),
      provider: Boolean(payment),
    });
    if (reads.has(action)) return jsonResponse({
      result: await rpc(config, 'commercial_admin_read', {
        p_actor: id, p_action: action, p_params: readParams(action, input),
      }, fetcher),
      provider: Boolean(payment),
    });
    if (!writes.has(action)) throw new Failure(400, 'invalid_input');
    const reference = string(input.reference, referencePattern);
    const operation = string(input.operation, uuid);
    const note = field(input.note, 200, true);
    const providerPayment = action === 'reconcile' ? string(input.paymentId, paymentIdPattern) : null;
    const mutation = await rpc(config, 'commercial_admin_mutate', {
      p_actor: id, p_action: action === 'reconcile' ? 'reconcile_claim' : action, p_reference: reference,
      p_operation: operation, p_note: note ?? null, p_payment: providerPayment,
    }, fetcher);
    if (!providerPayment) return jsonResponse({ result: mutation });
    try {
      if (!payment) throw new Failure(503, 'provider_unavailable');
      const observation = await normalizedObservation(payment, providerPayment);
      const result = await rpc(config, 'commercial_admin_reconcile', {
        p_actor: id, p_operation: operation, p_result: observation,
      }, fetcher);
      return jsonResponse({ result });
    } catch (error) {
      await rpc(config, 'commercial_admin_reconcile', { p_actor: id, p_operation: operation, p_result: null }, fetcher)
        .catch(() => undefined);
      if (error instanceof Failure) throw error;
      throw new Failure(503, 'provider_unavailable');
    }
  });
}

async function carrierOperation(config: Config, runtime: ShippingRuntime | undefined, admin: string, action: string, input: Json, fetcher: Fetch) {
  const reference = string(input.reference, referencePattern);
  const operation = input.operation == null ? null : string(input.operation, uuid);
  const request = (operationAction: string, data: Json = {}, operationKey = operation) => rpc(config, 'commercial_shipping_provider', {
    p_actor: admin, p_reference: reference, p_action: operationAction, p_operation: operationKey, p_data: data,
  }, fetcher);
  const details = await request('details', runtime ? { origin_hash: await shippingOrigin(config, runtime) } : {});
  if (action === 'carrier_details') return { ...(details ? record(details) : {}), available: Boolean(runtime), selected: Boolean(details) };
  if (runtime && action === 'carrier_quote') {
    const order = record(await request('quote_context'));
    return adminShippingRates(config, runtime, reference, admin, record(order.address), input);
  }
  if (runtime && action === 'carrier_select') {
    return request('select_rate', await adminShippingSelection(config, runtime, reference, admin, input.shippingGrant));
  }
  if (!runtime || !details || record(details).provider !== runtime.provider.name || record(details).environment !== config.mode) {
    throw new Failure(503, 'shipping_provider_unavailable');
  }
  const { provider } = runtime;
  if (action === 'carrier_release') return request('release', {}, string(input.rejectedOperation, uuid));
  if (action === 'carrier_create') {
    const claim = record(await request('claim', { origin_hash: await shippingOrigin(config, runtime) })) as unknown as ShippingClaim;
    if (!claim.send) throw new Failure(409, 'shipping_review');
    try {
      const evidence = await provider.create(claim.rate, claim.profile, claim.contact, claim.address);
      return await request('complete', evidencePayload(evidence));
    } catch (error) {
      if (error instanceof ShipmentRejected) return request('failed', { rejection: error.evidence });
      await request('failed').catch(() => undefined);
      throw new Failure(503, 'shipping_review');
    }
  }
  if (action === 'carrier_reconcile') {
    const lookup = record(await request('lookup'));
    const providerId = string(lookup.provider_id ?? input.provider_id, uuid);
    const evidence = await provider.lookup(providerId);
    if (evidence.id !== providerId || evidence.rate !== lookup.rate_id) throw new Failure(409, 'provider_mismatch');
    return request('complete', evidencePayload(evidence), null);
  }
  if (action !== 'carrier_refresh' && action !== 'carrier_label') throw new Failure(400, 'invalid_input');
  const data = record(await request(action === 'carrier_label' ? 'label' : 'lookup'));
  if (data.status !== 'recorded') throw new Failure(409, 'shipping_review');
  const providerId = string(data.provider_id, uuid);
  if (action === 'carrier_refresh') {
    const lease = crypto.randomUUID();
    const gate = (phase: string, delay?: number, data?: Json) => rpc(config, 'shipping_tracking_manual_gate', {
      p_actor: admin, p_reference: reference, p_environment: config.mode, p_operation: lease, p_action: phase, p_delay: delay ?? null, p_data: data ?? null,
    }, fetcher);
    if (await gate('claim') !== true) throw new Failure(429, 'try_later');
    let delay: number | undefined;
    try {
      const evidence = await provider.lookup(providerId);
      if (evidence.id !== providerId) throw new Failure(409, 'provider_mismatch');
      const result = await gate('complete', undefined, evidencePayload(evidence));
      if (result === false) throw new Failure(409, 'shipping_review');
      return result;
    } catch (error) {
      if (error instanceof ShippingRateLimited) {
        delay = error.retrySeconds;
        throw new Failure(429, 'try_later');
      }
      throw error;
    } finally { await gate('release', delay).catch(() => undefined); }
  }
  const evidence = await provider.lookup(providerId);
  if (evidence.id !== providerId) throw new Failure(409, 'provider_mismatch');
  const bytes = await provider.label(evidence);
  const current = record(await request('label'));
  if (current.provider_id !== providerId || (current.tracking && current.tracking !== evidence.tracking)) throw new Failure(409, 'provider_mismatch');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { pdf: btoa(binary) };
}
