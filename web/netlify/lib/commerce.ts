import { addressLength, addressLimits } from '../../src/data/checkout-address.ts';
import { quoteShipping, type ShippingRuntime } from './shipping.ts';

export type Env = Record<string, string | undefined>;
export interface Context { ip?: string }
export type Json = Record<string, unknown>;
export type Fetch = typeof fetch;

export const runtime = globalThis as typeof globalThis & { process?: { env?: Env } };
export const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const productId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
export const tokenPattern = /^[a-f0-9]{64}$/;

export class Failure extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}

export interface Config {
  origin: string;
  db: string;
  publicKey: string;
  serverKey: string;
  rateSecret: string;
  expireSecret?: string;
  mode: 'local' | 'test' | 'live';
  pricing: { pickup: boolean; delivery_cents?: number; reservation_minutes: number };
}

function baseUrl(value: string | undefined, local: boolean): string | undefined {
  try {
    const url = new URL(value ?? '');
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return;
    const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    if (local ? loopback && ['http:', 'https:'].includes(url.protocol) : url.protocol === 'https:' && !loopback) {
      return url.origin;
    }
  } catch { return; }
}

export function configFrom(env: Env, requireEnabled = true): Config | undefined {
  const mode = env.COMMERCIAL_CHECKOUT_MODE;
  if ((requireEnabled && env.COMMERCIAL_CHECKOUT_ENABLED !== 'true') || (mode !== 'local' && mode !== 'test' && mode !== 'live')) return;
  if (mode === 'live' && env.COMMERCE_LIVE_CONFIRMED !== 'true') return;
  const origin = baseUrl(env.APP_BASE_URL, mode === 'local');
  const db = baseUrl(env.COMMERCE_SUPABASE_URL, mode === 'local');
  const publicKey = env.COMMERCE_SUPABASE_PUBLISHABLE_KEY;
  const serverKey = env.COMMERCE_SUPABASE_SERVER_KEY;
  const rateSecret = env.COMMERCE_RATE_SECRET;
  const expireSecret = env.COMMERCE_EXPIRY_SECRET;
  const minutes = env.COMMERCE_RESERVATION_MINUTES ?? '20';
  const pickup = env.COMMERCE_PICKUP_ENABLED === 'true';
  const delivery = env.COMMERCE_MANUAL_DELIVERY_CENTS;
  if (!origin || !db || !publicKey || !serverKey || serverKey === publicKey || !rateSecret || rateSecret.length < 32
    || env.COMMERCE_TAX_MODE !== 'included' || !/^\d{1,2}$/.test(minutes) || +minutes < 1 || +minutes > 60
    || (delivery !== undefined && !/^\d{1,8}$/.test(delivery)) || (!pickup && delivery === undefined)) return;
  return {
    origin, db, publicKey, serverKey, rateSecret, mode,
    expireSecret: expireSecret && expireSecret.length >= 32 && expireSecret !== rateSecret ? expireSecret : undefined,
    pricing: { pickup, reservation_minutes: +minutes, ...(delivery === undefined ? {} : { delivery_cents: +delivery }) },
  };
}

export function jsonResponse(body: unknown, status = 200, headers?: HeadersInit): Response {
  const result = new Headers(headers);
  result.set('cache-control', 'private, no-store');
  result.set('referrer-policy', 'no-referrer');
  result.set('x-robots-tag', 'noindex, nofollow');
  result.set('x-content-type-options', 'nosniff');
  return Response.json(body, { status, headers: result });
}

export async function handle(operation: () => Promise<Response>): Promise<Response> {
  try { return await operation(); }
  catch (error) {
    if (error instanceof Failure) return jsonResponse({ error: error.code }, error.status);
    return jsonResponse({ error: 'temporarily_unavailable' }, 503);
  }
}

export function post(request: Request, config: Config, browser = true) {
  if (request.method !== 'POST') throw new Failure(405, 'method_not_allowed');
  if (browser && (request.headers.get('origin') !== config.origin || new URL(request.url).origin !== config.origin)) {
    throw new Failure(403, 'forbidden');
  }
}

export function record(value: unknown): Json {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Failure(400, 'invalid_input');
  return value as Json;
}

export async function body(request: Request, limit = 16000): Promise<Json> {
  if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
    throw new Failure(415, 'json_required');
  }
  if (Number(request.headers.get('content-length')) > limit) throw new Failure(413, 'request_too_large');
  const reader = request.body?.getReader();
  if (!reader) throw new Failure(400, 'invalid_input');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let source = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        throw new Failure(413, 'request_too_large');
      }
      source += decoder.decode(chunk.value, { stream: true });
    }
    return record(JSON.parse(source + decoder.decode()) as unknown);
  } catch (error) {
    if (error instanceof Failure) throw error;
    throw new Failure(400, 'invalid_input');
  } finally { reader.releaseLock(); }
}

export function string(value: unknown, pattern: RegExp): string {
  if (typeof value !== 'string' || !pattern.test(value)) throw new Failure(400, 'invalid_input');
  return value;
}

export function integer(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Failure(400, 'invalid_input');
  }
  return value;
}

export function field(value: unknown, max: number, optional = false): string | undefined {
  if (optional && (value === '' || value == null)) return undefined;
  // eslint-disable-next-line no-control-regex -- Reject control bytes in shipping and contact fields.
  if (typeof value !== 'string' || /[\x00-\x1f\x7f]/.test(value) || !value.trim() || addressLength(value) > max) {
    throw new Failure(400, 'invalid_input');
  }
  return value.trim();
}

export function checkoutInput(input: Json, create: boolean) {
  if (input.method !== 'pickup' && input.method !== 'manual') throw new Failure(400, 'invalid_delivery');
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 25) {
    throw new Failure(400, 'invalid_input');
  }
  const items = input.items.map((line: unknown) => {
    const item = record(line);
    return { sku: string(item.sku, /^[A-Z0-9][A-Z0-9-]{0,49}$/), quantity: integer(item.quantity, 1, 99) };
  }).sort((a, b) => a.sku.localeCompare(b.sku));
  if (new Set(items.map((item) => item.sku)).size !== items.length) throw new Failure(400, 'invalid_input');
  const selection = { method: input.method, items };
  if (!create) return selection;
  const name = field(input.name, 120);
  const email = string(field(input.email, 254)?.toLowerCase(), /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/);
  if (selection.method === 'pickup') return { ...selection, name, email };
  const phone = string(field(input.phone, 40)?.replace(/[ ().-]/g, ''), /^\+?\d{10,15}$/);
  const address = record(input.address);
  return {
    ...selection, name, email, phone,
    address: {
      postal_code: string(address.postal_code, /^\d{5}$/),
      state: field(address.state, addressLimits.state), municipality: field(address.municipality, addressLimits.municipality),
      neighborhood: field(address.neighborhood, addressLimits.neighborhood), street: field(address.street, addressLimits.street),
      exterior: field(address.exterior, addressLimits.exterior), interior: field(address.interior, addressLimits.interior, true),
      instructions: field(address.instructions, addressLimits.instructions, true),
    },
  };
}

export async function rpc(config: Config, name: string, params: Json, fetcher: Fetch = fetch): Promise<unknown> {
  const headers: Record<string, string> = { apikey: config.serverKey, 'content-type': 'application/json' };
  if (config.serverKey.startsWith('eyJ')) headers.authorization = 'Bearer ' + config.serverKey;
  const result = await fetcher(config.db + '/rest/v1/rpc/' + name, {
    method: 'POST', headers, body: JSON.stringify(params), signal: AbortSignal.timeout(7000), redirect: 'error',
  });
  if (result.ok) return result.json();
  const payload = await result.json().catch(() => ({})) as { code?: string };
  switch (payload.code) {
    case '42501': throw new Failure(403, 'forbidden');
    case 'P0002': throw new Failure(404, 'not_found');
    case 'P0102': throw new Failure(409, 'payment_exception_open');
    case 'P0101': throw new Failure(409, 'quote_changed');
    case 'P0003': throw new Failure(409, 'unavailable');
    case '23505': throw new Failure(409, 'request_conflict');
    case '22023':
    case '23502':
    case '23503':
    case '23514': throw new Failure(400, 'invalid_input');
    default: throw new Failure(503, 'temporarily_unavailable');
  }
}

export const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
export async function hmacKey(secret: string, usages: KeyUsage[]) {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, usages);
}

export async function rate(config: Config, context: Context, scope: string, max: number, fetcher: Fetch) {
  const ip = context.ip ?? 'unknown';
  const key = await hmacKey(config.rateSecret, ['sign']);
  const bucket = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(scope + ':' + ip));
  if (await rpc(config, 'commercial_rate_limit', { p_bucket: hex(bucket), p_limit: max }, fetcher) !== true) {
    throw new Failure(429, 'try_later');
  }
}

export async function actor(request: Request, config: Config, fetcher: Fetch): Promise<string> {
  const authorization = request.headers.get('authorization');
  if (!authorization || !/^Bearer [\w.-]{20,4096}$/.test(authorization)) throw new Failure(401, 'sign_in');
  const result = await fetcher(config.db + '/auth/v1/user', {
    headers: { apikey: config.publicKey, authorization }, redirect: 'error', signal: AbortSignal.timeout(7000),
  });
  if (result.status === 401 || result.status === 403) throw new Failure(401, 'sign_in');
  if (!result.ok) throw new Failure(503, 'temporarily_unavailable');
  const { id } = await result.json() as { id?: string };
  if (!id || !productId.test(id)) throw new Failure(401, 'sign_in');
  return id;
}

export function createCheckoutHandler(config: Config | undefined, fetcher: Fetch = fetch, enabled = true, shipping?: ShippingRuntime, whatsapp = false) {
  return (request: Request, context: Context = {}) => handle(async () => {
    if (!config) {
      if (request.method === 'GET') return jsonResponse({ enabled: false });
      throw new Failure(503, 'commercial_disabled');
    }
    if (request.method === 'GET') return jsonResponse({
      enabled, simulatedProvider: config.mode !== 'live', pickup: config.pricing.pickup, manual: config.pricing.delivery_cents !== undefined,
      ...(shipping ? { carrier: true } : {}),
      ...(whatsapp ? { whatsapp: true } : {}),
    });
    post(request, config);

    const input = await body(request);
    if (input.action === 'availability') {
      if (!enabled) throw new Failure(503, 'commercial_disabled');
      await rate(config, context, 'availability', 80, fetcher);
      if (!Array.isArray(input.skus) || input.skus.length < 1 || input.skus.length > 100) throw new Failure(400, 'invalid_input');
      const skus = input.skus.map((sku: unknown) => string(sku, /^[A-Z0-9][A-Z0-9-]{0,49}$/));
      return jsonResponse(await rpc(config, 'commercial_availability', { p_skus: skus }, fetcher));
    }
    await rate(config, context, 'checkout', 40, fetcher);
    if (input.action !== 'quote' && input.action !== 'get') {
      throw new Failure(400, 'invalid_input');
    }
    if (input.action === 'quote' && !enabled) throw new Failure(503, 'commercial_disabled');
    if (input.action === 'quote' && input.method === 'carrier') {
      await rate(config, context, 'shipping-quotes', 6, fetcher);
      return jsonResponse(await quoteShipping(config, shipping, input, fetcher));
    }
    const result = await rpc(config, 'commercial_guest', {
      p_action: input.action,
      p_token: input.action === 'quote' ? null : string(input.token, tokenPattern),
      p_key: null,
      p_request: input.action === 'get' ? {} : checkoutInput(input, false),
      p_config: config.pricing,
    }, fetcher);
    return jsonResponse(input.action === 'get' ? { ...record(result), simulation: config.mode !== 'live' } : result);
  });
}

export function createStockHandler(config: Config | undefined, fetcher: Fetch = fetch) {
  return (request: Request, context: Context = {}) => handle(async () => {
    if (!config) throw new Failure(503, 'commercial_disabled');
    post(request, config);
    await rate(config, context, 'stock', 60, fetcher);
    const administrator = await actor(request, config, fetcher);
    const input = await body(request);
    return jsonResponse(await rpc(config, 'commercial_inventory_adjust', {
      p_actor: administrator,
      p_product: string(input.product, productId),
      p_delta: integer(input.delta, -1000000, 1000000),
      p_threshold: input.threshold == null ? null : integer(input.threshold, 0, 1000000),
      p_reason: field(input.reason, 200),
      p_operation: string(input.operation, uuid),
    }, fetcher));
  });
}

export function createExpiryHandler(config: Config | undefined, fetcher: Fetch = fetch) {
  return (request: Request) => handle(async () => {
    if (!config?.expireSecret) throw new Failure(503, 'commercial_disabled');
    post(request, config, false);
    const authorization = request.headers.get('authorization');
    if (!authorization?.startsWith('Bearer ') || authorization.length > 512) throw new Failure(401, 'forbidden');
    const key = await hmacKey(config.rateSecret, ['sign', 'verify']);
    const encode = new TextEncoder();
    const expected = await crypto.subtle.sign('HMAC', key, encode.encode(config.expireSecret));
    if (!await crypto.subtle.verify('HMAC', key, expected, encode.encode(authorization.slice(7)))) {
      throw new Failure(401, 'forbidden');
    }
    return jsonResponse({ released: await rpc(config, 'commercial_expire', { p_limit: 100 }, fetcher) });
  });
}
