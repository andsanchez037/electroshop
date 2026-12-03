import { checkoutInput, Failure, hex, hmacKey, record, rpc, string, type Config, type Env, type Fetch, type Json } from './commerce.ts';
import { localShipping, mexicanDestination, packageProfile, skydropx, type PackageProfile, type ShipmentEvidence, type ShippingProvider, type ShippingRate } from './shipping-provider.ts';

export interface ShippingRuntime {
  provider: ShippingProvider;
  profile: (sku: string) => PackageProfile | undefined;
}

export function shippingRuntime(env: Env, mode: Config['mode'] | undefined, fetcher: Fetch = fetch): ShippingRuntime | undefined {
  if (!mode || env.SHIPPING_ENABLED !== 'true' || env.SHIPPING_ENVIRONMENT !== mode) return;
  const provider = mode === 'local' && env.SHIPPING_PROVIDER === 'mock' ? localShipping()
    : mode !== 'local' && env.SHIPPING_PROVIDER === 'skydropx' ? skydropx(env, mode, fetcher) : undefined;
  if (!provider || !env.SHIPPING_PACKAGE_PROFILES) return;
  const profiles = new Map<string, PackageProfile>();
  try {
    for (const [sku, value] of Object.entries(record(JSON.parse(env.SHIPPING_PACKAGE_PROFILES)))) {
      if (!/^[A-Z0-9][A-Z0-9-]{0,49}$/.test(sku)) return;
      profiles.set(sku, packageProfile(value));
    }
  } catch { return; }
  return { provider, profile: sku => profiles.get(sku) };
}

const encode = new TextEncoder();
const asBytes = (value: string) => Uint8Array.from(value.match(/../g) ?? [], pair => Number.parseInt(pair, 16));
const quoteError = () => new Failure(409, 'quote_changed');

async function signedRates(config: Config, runtime: ShippingRuntime, rates: ShippingRate[], profile: PackageProfile, scope: string, binding: Json) {
  const now = Math.floor(Date.now() / 1000);
  const key = await hmacKey(config.rateSecret, ['sign']);
  return Promise.all(rates.map(async rate => {
    const bytes = encode.encode(JSON.stringify({ ...rate, profile, ...binding, environment: config.mode, provider: runtime.provider.name,
      expires: now + 600, provider_expires: now + 23 * 3600 }));
    const mac = await crypto.subtle.sign('HMAC', key, encode.encode(scope + ':' + hex(bytes.buffer)));
    return { id: rate.id, name: rate.name, service: rate.service, days: rate.days, cents: rate.cents, grant: hex(bytes.buffer) + '.' + hex(mac) };
  }));
}

async function checkedRate(config: Config, runtime: ShippingRuntime, input: unknown, scope: string) {
  const grant = string(input, /^(?:[a-f0-9]{2}){1,1700}\.[a-f0-9]{64}$/);
  const [data, signature] = grant.split('.');
  const key = await hmacKey(config.rateSecret, ['verify']);
  if (!data || !signature || !await crypto.subtle.verify('HMAC', key, asBytes(signature), encode.encode(scope + ':' + data))) throw quoteError();
  const quote = record(JSON.parse(new TextDecoder().decode(asBytes(data))));
  if (quote.environment !== config.mode || quote.provider !== runtime.provider.name) throw quoteError();
  return quote;
}

function shippingRequest(input: Json) {
  const checkout = checkoutInput({ ...input, method: 'manual' }, true);
  const [line] = checkout.items;
  if (checkout.items.length !== 1 || line?.quantity !== 1 || !('address' in checkout)) throw new Failure(409, 'package_unavailable');
  return { checkout, sku: line.sku };
}

async function requestFingerprint(config: Config, value: ReturnType<typeof shippingRequest>['checkout']) {
  const key = await hmacKey(config.rateSecret, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encode.encode('shipping-address:' + JSON.stringify({ items: value.items, address: value.address }))));
}

export async function quoteShipping(config: Config, runtime: ShippingRuntime | undefined, input: Json, fetcher: Fetch) {
  if (!runtime) throw new Failure(503, 'shipping_provider_unavailable');
  const { checkout: request, sku } = shippingRequest(input);
  const profile = runtime.profile(sku);
  if (!profile) throw new Failure(409, 'package_unavailable');
  const subtotal = record(await rpc(config, 'commercial_guest', { p_action: 'quote', p_token: null, p_key: null,
    p_request: { method: 'manual', items: request.items }, p_config: { ...config.pricing, delivery_cents: 0 } }, fetcher));
  const rates = await runtime.provider.quote(mexicanDestination(record(request.address)), profile);
  const fingerprint = await requestFingerprint(config, request);
  const choices = await signedRates(config, runtime, rates, profile, 'shipping-rate', { fingerprint });
  return { ...subtotal, choices };
}

export async function selectedShipping(config: Config, runtime: ShippingRuntime | undefined, input: Json) {
  if (!runtime) throw new Failure(503, 'shipping_provider_unavailable');
  const { checkout: request, sku } = shippingRequest(input);
  const quote = await checkedRate(config, runtime, input.shippingGrant, 'shipping-rate');
  if (quote.fingerprint !== await requestFingerprint(config, request)
    || JSON.stringify(quote.profile) !== JSON.stringify(runtime.profile(sku))) throw quoteError();
  return { quote, request: { ...request, shipping_rate: quote.id } };
}

export async function adminShippingRates(config: Config, runtime: ShippingRuntime, reference: string, actor: string, address: Json, input: Json) {
  const profile = packageProfile(input);
  const rates = await runtime.provider.quote(mexicanDestination(address), profile);
  return signedRates(config, runtime, rates, profile, 'admin-shipping-rate', { reference, actor });
}

export async function adminShippingSelection(config: Config, runtime: ShippingRuntime, reference: string, actor: string, grant: unknown) {
  const quote = await checkedRate(config, runtime, grant, 'admin-shipping-rate');
  if (quote.reference !== reference || quote.actor !== actor) throw quoteError();
  return quote;
}

export function evidencePayload(evidence: ShipmentEvidence) {
  const { id, rate, tracking, status, observed, label } = evidence;
  return { id, rate, tracking, status, observed, label_available: Boolean(label) };
}

export type ShippingClaim = { send: boolean; provider: string; environment: string; rate: ShippingRate; profile: PackageProfile; contact: Json; address: Json };
