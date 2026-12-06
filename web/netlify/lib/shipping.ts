import { checkoutInput, Failure, hex, hmacKey, integer, record, rpc, string, type Config, type Env, type Fetch, type Json } from './commerce.ts';
import { localShipping, mexicanDestination, packageProfile, skydropx, type PackageProfile, type ShipmentEvidence, type ShippingProvider, type ShippingRate } from './shipping-provider.ts';

export interface ShippingRuntime {
  provider: ShippingProvider;
  profile: (sku: string) => PackageProfile | undefined;
  boxes?: readonly Packaging[];
}

interface Packaging { id: string; inner: number[]; outer: number[]; tare: number; max: number; type: string }

function packaging(input: unknown): Packaging {
  const data = record(input);
  const dimensions = (value: unknown) => {
    if (!Array.isArray(value) || value.length !== 3) throw new Failure(400, 'invalid_input');
    return value.map(size => integer(size, 1, 300));
  };
  const inner = dimensions(data.inner_cm);
  const outer = dimensions(data.outer_cm);
  if (inner.some((size, index) => size > (outer[index] ?? 0))) throw new Failure(400, 'invalid_input');
  return { id: string(data.id, /^[a-z0-9-]{1,32}$/), inner, outer, tare: integer(data.tare_g, 1, 99999),
    max: integer(data.max_g, 1, 100000), type: string(data.package_type, /^[A-Z0-9]{1,8}$/) };
}

export function packCart(runtime: ShippingRuntime, lines: readonly { sku: string; quantity: number }[]) {
  let grams = 0;
  let length = 0;
  let width = 0;
  let height = 0;
  let goodsCode: string | undefined;
  for (const { sku, quantity } of lines) {
    const part = runtime.profile(sku);
    if (!part || (goodsCode && part.consignment_note !== goodsCode)) return;
    goodsCode = part.consignment_note;
    grams += Math.round(part.weight * 1000) * quantity;
    length = Math.max(length, part.length);
    width = Math.max(width, part.width);
    height += part.height * quantity;
  }
  if (!goodsCode) return;
  // Stack upright, including each unit's protective packaging. No rotation or volume-only fit.
  const box = runtime.boxes?.find(candidate => grams + candidate.tare <= candidate.max
    && length <= candidate.inner[0]! && width <= candidate.inner[1]! && height <= candidate.inner[2]!);
  if (box) return { profile: { weight: (grams + box.tare) / 1000, length: box.outer[0]!, width: box.outer[1]!, height: box.outer[2]!,
    consignment_note: goodsCode, package_type: box.type }, box };
  if (lines.length === 1 && lines[0]?.quantity === 1 && !runtime.boxes?.length) return { profile: runtime.profile(lines[0].sku)! };
}

export function configuredShippingProvider(env: Env, mode: Config['mode'] | undefined, fetcher: Fetch = fetch) {
  if (!mode || env.SHIPPING_ENABLED !== 'true' || env.SHIPPING_ENVIRONMENT !== mode) return;
  return mode === 'local' && env.SHIPPING_PROVIDER === 'mock' ? localShipping()
    : mode !== 'local' && env.SHIPPING_PROVIDER === 'skydropx' ? skydropx(env, mode, fetcher) : undefined;
}

export function shippingRuntime(env: Env, mode: Config['mode'] | undefined, fetcher: Fetch = fetch): ShippingRuntime | undefined {
  const provider = configuredShippingProvider(env, mode, fetcher);
  if (!provider || !env.SHIPPING_PACKAGE_PROFILES) return;
  const profiles = new Map<string, PackageProfile>();
  let boxes: Packaging[] | undefined;
  try {
    for (const [sku, value] of Object.entries(record(JSON.parse(env.SHIPPING_PACKAGE_PROFILES)))) {
      if (!/^[A-Z0-9][A-Z0-9-]{0,49}$/.test(sku)) return;
      profiles.set(sku, packageProfile(value));
    }
    if (env.SHIPPING_PACKAGING_PROFILES) {
      const parsed: unknown = JSON.parse(env.SHIPPING_PACKAGING_PROFILES);
      if (!Array.isArray(parsed) || !parsed.length || parsed.length > 30) return;
      boxes = parsed.map(packaging);
      if (new Set(boxes.map(box => box.id)).size !== boxes.length) return;
      boxes.sort((a, b) => a.outer.reduce((x, y) => x * y, 1) - b.outer.reduce((x, y) => x * y, 1) || a.id.localeCompare(b.id));
    }
  } catch { return; }
  return { provider, profile: sku => profiles.get(sku), boxes };
}

const encode = new TextEncoder();
const asBytes = (value: string) => Uint8Array.from(value.match(/../g) ?? [], pair => Number.parseInt(pair, 16));
const quoteError = () => new Failure(409, 'quote_changed');
export async function shippingOrigin(config: Config, runtime: ShippingRuntime) {
  if (!runtime.provider.originEvidence) throw quoteError();
  const key = await hmacKey(config.rateSecret, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encode.encode('shipping-origin-v1:' + runtime.provider.originEvidence)));
}

async function signedRates(config: Config, runtime: ShippingRuntime, rates: ShippingRate[], profile: PackageProfile, scope: string, binding: Json) {
  const now = Math.floor(Date.now() / 1000);
  const key = await hmacKey(config.rateSecret, ['sign']);
  return Promise.all(rates.map(async rate => {
    const bytes = encode.encode(JSON.stringify({ ...rate, profile, ...binding, origin_hash: await shippingOrigin(config, runtime), environment: config.mode, provider: runtime.provider.name,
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
  if (quote.environment !== config.mode || quote.provider !== runtime.provider.name || quote.origin_hash !== await shippingOrigin(config, runtime)) throw quoteError();
  return quote;
}

function shippingRequest(input: Json) {
  const checkout = checkoutInput({ ...input, method: 'manual' }, true);
  if (!('address' in checkout)) throw new Failure(409, 'package_unavailable');
  return checkout;
}

async function requestFingerprint(config: Config, runtime: ShippingRuntime, value: ReturnType<typeof shippingRequest>) {
  const key = await hmacKey(config.rateSecret, ['sign']);
  const units = value.items.map(({sku}) => runtime.profile(sku));
  return hex(await crypto.subtle.sign('HMAC', key, encode.encode('shipping-address:' + JSON.stringify({ items: value.items, address: value.address, units }))));
}

export async function quoteShipping(config: Config, runtime: ShippingRuntime | undefined, input: Json, fetcher: Fetch) {
  if (!runtime) throw new Failure(503, 'shipping_provider_unavailable');
  const request = shippingRequest(input);
  const packed = packCart(runtime, request.items);
  if (!packed) throw new Failure(409, 'package_unavailable');
  const subtotal = record(await rpc(config, 'commercial_guest', { p_action: 'quote', p_token: null, p_key: null,
    p_request: { method: 'manual', items: request.items }, p_config: { ...config.pricing, delivery_cents: 0 } }, fetcher));
  const rates = await runtime.provider.quote(mexicanDestination(record(request.address)), packed.profile);
  const fingerprint = await requestFingerprint(config, runtime, request);
  const choices = await signedRates(config, runtime, rates, packed.profile, 'shipping-rate', { fingerprint, box: packed.box });
  return { ...subtotal, choices };
}

export async function selectedShipping(config: Config, runtime: ShippingRuntime | undefined, input: Json) {
  if (!runtime) throw new Failure(503, 'shipping_provider_unavailable');
  const request = shippingRequest(input);
  const packed = packCart(runtime, request.items);
  const quote = await checkedRate(config, runtime, input.shippingGrant, 'shipping-rate');
  if (!packed || quote.fingerprint !== await requestFingerprint(config, runtime, request)
    || JSON.stringify(quote.profile) !== JSON.stringify(packed.profile) || JSON.stringify(quote.box) !== JSON.stringify(packed.box)) throw quoteError();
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
