import {
  actor, body, Failure, field, handle, integer, jsonResponse, post, rate, rpc, string, uuid,
  type Config, type Context, type Fetch, type Json,
} from './commerce.ts';
import { normalizedObservation, type PaymentRuntime } from './checkout-pro.ts';
import { paymentIdPattern, referencePattern } from './mercado-pago.ts';

const reads = new Set(['overview', 'orders', 'detail', 'inventory', 'movements', 'payments', 'customers']);
const writes = new Set(['prepare', 'ready_dispatch', 'cancel', 'flag_review', 'note', 'refund_request', 'reconcile']);
const code = /^[a-z_]{3,30}$/;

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

export function createCommercialAdminHandler(config: Config | undefined, payment: PaymentRuntime | undefined, fetcher: Fetch = fetch) {
  return (request: Request, context: Context = {}) => handle(async () => {
    if (!config) throw new Failure(503, 'commercial_admin_not_configured');
    post(request, config);
    await rate(config, context, 'commercial-admin', 90, fetcher);
    const id = await actor(request, config, fetcher);
    const input = await body(request, 8000);
    const action = string(input.action, code);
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
