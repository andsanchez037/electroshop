import {
  body, checkoutInput, configFrom, Failure, handle, hex, hmacKey, integer, jsonResponse, post,
  rate, record, rpc, string, tokenPattern, uuid, type Config, type Context, type Env, type Fetch, type Json,
} from './commerce.ts';
import { createMercadoPago, paymentIdPattern, providerConfig, type Option, type Order, type PaymentProvider } from './mercado-pago.ts';

export interface PaymentRuntime {
  config: Config;
  provider: PaymentProvider;
  webhookSecret: string;
  enabled: boolean;
}

export function paymentRuntime(env: Env): PaymentRuntime | undefined {
  const config = configFrom(env, false);
  const settings = providerConfig(config, env);
  if (!config || !settings) return;
  return {
    config, webhookSecret: settings.secret, provider: createMercadoPago(config, settings),
    enabled: env.COMMERCIAL_CHECKOUT_ENABLED === 'true',
  };
}

type Attempt = { state: string; create: boolean; checkout_url?: string; preference_id?: string; order: Order };
const asAttempt = (value: unknown) => record(value) as unknown as Attempt;

export function createPaymentHandler(runtime: PaymentRuntime | undefined, fetcher: Fetch = fetch) {
  return (request: Request, context: Context = {}) => handle(async () => {
    if (!runtime?.enabled) throw new Failure(503, 'commercial_disabled');
    const { config, provider } = runtime;
    post(request, config);
    await rate(config, context, 'new-payment', 15, fetcher);
    const input = await body(request);
    if (input.action !== 'start' && input.action !== 'resume') throw new Failure(400, 'invalid_input');
    const claim = (action: string, option?: Option, create = false) => rpc(config, 'checkout_pro_attempt', {
      p_action: action, p_token: string(input.token, tokenPattern),
      p_key: create ? string(input.key, uuid) : null, p_request: create ? checkoutInput(input, true) : null,
      p_config: create ? config.pricing : null, p_total: create ? integer(input.total, 1, Number.MAX_SAFE_INTEGER) : null,
      p_provider: provider.name, p_environment: config.mode,
      p_preference: option?.id ?? null, p_url: option?.url ?? null,
    }, fetcher).then(asAttempt);

    const attempt = await claim('claim', undefined, input.action === 'start');
    let output = attempt;
    if (attempt.state !== 'ready') {
      try {
        const preference = attempt.create ? await provider.create(attempt.order) : await provider.recover(attempt.order);
        if (!preference) throw new Failure(409, 'payment_review');
        output = await claim('ready', preference);
      } catch {
        await claim('review').catch(() => undefined);
        throw new Failure(503, 'payment_review');
      }
    }
    if (!output.checkout_url || !output.preference_id) throw new Failure(503, 'payment_review');
    return jsonResponse({ reference: output.order.reference, redirect: provider.redirect(output.checkout_url, output.preference_id) });
  });
}

const signatureId = /^[A-Za-z0-9._-]{1,100}$/;
const encoder = new TextEncoder();

async function notification(request: Request, secret: string, now: number) {
  const url = new URL(request.url);
  const entries = url.searchParams.getAll('data.id');
  const id = entries[0] ?? '';
  const requestId = request.headers.get('x-request-id') ?? '';
  const raw = request.headers.get('x-signature') ?? '';
  if (entries.length !== 1 || !paymentIdPattern.test(id) || !signatureId.test(requestId) || raw.length > 256
    || url.searchParams.getAll('type').length !== 1 || url.searchParams.get('type') !== 'payment') {
    throw new Failure(401, 'invalid_signature');
  }
  const parts = raw.split(',').map((part) => part.trim());
  const stamp = parts.find((part) => part.startsWith('ts='))?.slice(3) ?? '';
  const signature = parts.find((part) => part.startsWith('v1='))?.slice(3) ?? '';
  if (parts.length !== 2 || !/^(?:\d{10}|\d{13})$/.test(stamp) || !/^[a-f\d]{64}$/i.test(signature)) {
    throw new Failure(401, 'invalid_signature');
  }
  const manifest = encoder.encode('id:' + id + ';request-id:' + requestId + ';ts:' + stamp + ';');
  const key = await hmacKey(secret, ['verify']);
  const bytes = Uint8Array.from(signature.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
  if (!await crypto.subtle.verify('HMAC', key, bytes, manifest)) throw new Failure(401, 'invalid_signature');
  const emitted = Number(stamp) * (stamp.length === 10 ? 1000 : 1);
  return {
    id, event: hex(await crypto.subtle.digest('SHA-256', manifest)),
    recent: emitted >= now - 3600000 && emitted <= now + 300000,
  };
}

export async function observePayment(runtime: PaymentRuntime, id: string, event: string, fetcher: Fetch,
  expectedReference?: string) {
  const observation = await runtime.provider.payment(id);
  if (observation.id !== id || (expectedReference && observation.reference !== expectedReference)) {
    throw new Failure(409, 'provider_mismatch');
  }
  return rpc(runtime.config, 'checkout_pro_observe', {
    p_environment: runtime.config.mode, p_provider: runtime.provider.name, p_event: event,
    p_payment: observation.id, p_reference: observation.reference, p_status: observation.state,
    p_cents: observation.cents, p_refunded: observation.refund, p_currency: 'MXN', p_observed: observation.observed,
  }, fetcher);
}

export function createWebhookHandler(runtime: PaymentRuntime | undefined, fetcher: Fetch = fetch, clock = Date.now) {
  return (request: Request) => handle(async () => {
    if (!runtime) throw new Failure(503, 'commercial_disabled');
    const { config, provider, webhookSecret } = runtime;
    post(request, config, false);
    const { id, event, recent } = await notification(request, webhookSecret, clock());
    const input: Json = await body(request, 8192);
    if (input.type !== 'payment' || String(record(input.data).id) !== id) throw new Failure(400, 'invalid_input');
    if (await rpc(config, 'checkout_pro_event_recorded', { p_provider: provider.name, p_event: event, p_payment: id }, fetcher) === true) {
      return jsonResponse({ received: true });
    }
    if (!recent) throw new Failure(401, 'invalid_signature');
    const outcome = await observePayment(runtime, id, event, fetcher);
    if (outcome !== 'recorded' && outcome !== 'duplicate' && outcome !== 'stale') {
      throw new Failure(503, 'temporarily_unavailable');
    }
    return jsonResponse({ received: true });
  });
}
