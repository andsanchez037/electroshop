import { Failure, field, integer, record, string, uuid, type Env, type Fetch, type Json } from './commerce.ts';

type Geography = { country_code: 'MX'; postal_code: string; area_level1: string; area_level2: string; area_level3: string };
type Parcel = { weight: number; length: number; width: number; height: number };
export interface PackageProfile extends Parcel { consignment_note: string; package_type: string }
export interface ShippingRate { id: string; carrier: string; name: string; service: string; cents: number; days: number | null }
export interface ShipmentEvidence { id: string; rate?: string; tracking?: string; label?: string; status?: string; observed?: string }
export interface ShippingProvider {
  name: 'mock' | 'skydropx';
  originEvidence?: string;
  quote(destination: Geography, parcel: Parcel): Promise<ShippingRate[]>;
  create(rate: ShippingRate, profile: PackageProfile, contact: Json, address: Json): Promise<ShipmentEvidence>;
  lookup(id: string): Promise<ShipmentEvidence>;
  label(evidence: ShipmentEvidence): Promise<Uint8Array<ArrayBuffer>>;
}

const providerError = () => new Failure(503, 'shipping_provider_unavailable');
function rateLimit(response: Response) {
  if (response.status !== 429) return;
  const header = response.headers.get('retry-after') ?? '';
  const seconds = /^\d{1,6}$/.test(header) ? Number(header) : Math.ceil((Date.parse(header) - Date.now()) / 1000);
  throw new ShippingRateLimited(Number.isFinite(seconds) ? Math.max(60, Math.min(seconds, 21600)) : 900);
}
export class ShipmentRejected extends Error {
  readonly evidence: 'not_submitted' | 'unauthenticated';
  constructor(evidence: ShipmentRejected['evidence']) {
    super(evidence);
    this.evidence = evidence;
  }
}
export class ShippingRateLimited extends Error {
  readonly retrySeconds: number;
  constructor(retrySeconds: number) {
    super('shipping_provider_unavailable');
    this.retrySeconds = retrySeconds;
  }
}
const encoder = new TextEncoder();
const carrierCode = /^[a-zA-Z0-9_-]{1,60}$/;
const trackingCode = /^[a-zA-Z0-9._-]{1,80}$/;
const trimmed = (value: unknown, length: number) => field(value, length) ?? '';

export function mexicanDestination(address: Json): Geography {
  return {
    country_code: 'MX', postal_code: string(address.postal_code, /^\d{5}$/),
    area_level1: trimmed(address.state, 100), area_level2: trimmed(address.municipality, 100), area_level3: trimmed(address.neighborhood, 100),
  };
}

export function packageProfile(input: unknown): PackageProfile {
  const data = record(input);
  return {
    weight: integer(data.weight_g, 1, 100000) / 1000, length: integer(data.length_cm, 1, 300),
    width: integer(data.width_cm, 1, 300), height: integer(data.height_cm, 1, 300),
    consignment_note: string(data.consignment_note, /^\d{8}$/), package_type: string(data.package_type, /^[A-Z0-9]{1,8}$/),
  };
}

function normalizedRate(value: unknown): ShippingRate | undefined {
  const r = record(value);
  if (r.success !== true || r.currency_code !== 'MXN' || r.shipment_creation_type !== 'single') return;
  const match = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(String(r.total));
  if (!match) return;
  return {
    id: string(r.id, uuid), carrier: string(r.provider_name, carrierCode), name: trimmed(r.provider_display_name, 80),
    service: trimmed(r.provider_service_name, 100), cents: Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')),
    days: typeof r.days === 'number' && Number.isInteger(r.days) && r.days > 0 && r.days <= 365 ? r.days : null,
  };
}

function evidence(value: unknown): ShipmentEvidence {
  const response = record(value);
  const data = record(response.data);
  const id = string(data.id, uuid);
  const packages = Array.isArray(response.included) ? response.included.map(record).filter(item => item.type === 'packages') : [];
  const onlyPackage = packages.length === 1 ? packages[0] : undefined;
  const item = onlyPackage ? record(onlyPackage.attributes) : {};
  const attributes = record(data.attributes);
  const raw = item.updated_at;
  const rate = attributes.rate_id ?? (attributes.rate ? record(attributes.rate).id : undefined);
  const tracking = String(item.tracking_number ?? '');
  return {
    id, rate: typeof rate === 'string' && uuid.test(rate) ? rate : undefined,
    tracking: trackingCode.test(tracking) ? tracking : undefined,
    label: typeof item.label_url === 'string' ? item.label_url : undefined,
    status: item.returned === true && item.returned_status === 'delivered' ? 'returned'
      : item.tracking_status === 'last_mile' ? 'out_for_delivery' : typeof item.tracking_status === 'string' ? item.tracking_status : undefined,
    observed: typeof raw === 'string' && Number.isFinite(Date.parse(raw)) ? new Date(raw).toISOString() : undefined,
  };
}

async function readPdf(response: Response): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'application/pdf' || !response.body) throw providerError();
  const reader = response.body.getReader();
  const bytes = new Uint8Array(2_000_000);
  let offset = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      if (part.value.length > bytes.length - offset) { await reader.cancel(); throw providerError(); }
      bytes.set(part.value, offset);
      offset += part.value.length;
    }
  } finally { reader.releaseLock(); }
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw providerError();
  return bytes.slice(0, offset);
}

export function skydropx(env: Env, mode: 'test' | 'live', fetcher: Fetch): ShippingProvider | undefined {
  const client = env.SKYDROPX_CLIENT_ID;
  const secret = env.SKYDROPX_CLIENT_SECRET;
  if (!client || !secret || !env.SKYDROPX_ORIGIN_JSON) return;
  const host = mode === 'test' ? 'https://sb-pro.skydropx.com' : 'https://api-pro.skydropx.com';
  let geography: Geography;
  let sender: Json;
  try {
    const origin = record(JSON.parse(env.SKYDROPX_ORIGIN_JSON));
    geography = mexicanDestination(origin);
    sender = { street1: trimmed(origin.street1, 120), name: trimmed(origin.name, 30), company: trimmed(origin.company, 60),
      phone: string(origin.phone, /^\+?\d{10,15}$/), email: string(origin.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/), reference: trimmed(origin.reference, 30) };
  } catch { return; }
  const labelHosts = new Set([new URL(host).hostname, ...(env.SKYDROPX_LABEL_HOSTS ?? '').split(',').map(value => value.trim()).filter(value => /^[a-z0-9.-]+\.skydropx\.com$/.test(value))]);
  function labelDestination(value: string | undefined): URL | undefined {
    try {
      const url = new URL(value ?? '');
      if (url.protocol === 'https:' && !url.username && !url.password && !url.port && labelHosts.has(url.hostname)) return url;
    } catch { return; }
  }
  function shipment(payload: Json) {
    const result = evidence(payload);
    return { ...result, label: labelDestination(result.label)?.href };
  }
  let token: { value: string; expires: number } | undefined;
  let authenticating: Promise<string> | undefined;
  async function accessToken() {
    if (token && token.expires > Date.now() + 60_000) return token.value;
    if (!authenticating) authenticating = (async () => {
      const result = await fetcher(host + '/api/v1/oauth/token', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4000),
        body: new URLSearchParams({ grant_type: 'client_credentials', client_id: client!, client_secret: secret! }) });
      rateLimit(result);
      if (!result.ok) throw providerError();
      const payload = record(await result.json());
      const value = string(payload.access_token, /^[\w.~+/=-]{16,4096}$/);
      token = { value, expires: Date.now() + integer(payload.expires_in, 1, 7200) * 1000 };
      return value;
    })().finally(() => { authenticating = undefined; });
    return authenticating;
  }
  let nextRequest = 0;
  async function api(path: string, payload?: Json): Promise<Json> {
    const creating = path === '/shipments/' && Boolean(payload);
    const value = await accessToken().catch(error => {
      if (creating) throw new ShipmentRejected('not_submitted');
      throw error;
    });
    const start = Math.max(nextRequest, Date.now());
    nextRequest = start + 525;
    if (start > Date.now()) await new Promise(resolve => setTimeout(resolve, start - Date.now()));
    const response = await fetcher(host + '/api/v1' + path, { method: payload ? 'POST' : 'GET', redirect: 'error',
      headers: { authorization: 'Bearer ' + value, 'content-type': 'application/json', accept: 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined, signal: AbortSignal.timeout(5000) });
    if (response.status === 401 && token?.value === value) token = undefined;
    if (creating && response.status === 401) throw new ShipmentRejected('unauthenticated');
    rateLimit(response);
    if (!response.ok) throw providerError();
    return record(await response.json());
  }
  return {
    name: 'skydropx',
    originEvidence: JSON.stringify({ version: 1, geography, sender }),
    async quote(destination, { weight, length, width, height }) {
      let quote = await api('/quotations', { quotation: { address_from: geography, address_to: destination, parcels: [{ weight, length, width, height }] } });
      const id = string(quote.id, uuid);
      for (let read = 0; quote.is_completed !== true && read < 3; read++) quote = await api('/quotations/' + id);
      if (quote.id !== id || quote.is_completed !== true || !Array.isArray(quote.rates)) throw providerError();
      return quote.rates.flatMap(rate => { try { return normalizedRate(rate) ?? []; } catch { return []; } }).slice(0, 25);
    },
    async create(rate, profile, contact, address) {
      const recipient = trimmed(contact.name, 120);
      const payload = await api('/shipments/', { shipment: {
        rate_id: rate.id, unique_shipment: true, carrier_name: rate.carrier, address_from: sender,
        address_to: { street1: [address.street, address.exterior, address.interior].filter(Boolean).join(' '), name: Array.from(recipient).slice(0, 30).join(''),
          company: Array.from(recipient).slice(0, 60).join(''), phone: contact.phone, email: contact.email,
          further_information: typeof address.instructions === 'string' ? Array.from(address.instructions).slice(0, 70).join('') : undefined },
        packages: [{ package_number: '1', package_protected: false, consignment_note: profile.consignment_note, package_type: profile.package_type }],
      } });
      return shipment(payload);
    },
    async lookup(id) { return shipment(await api('/shipments/' + string(id, uuid))); },
    async label(result) {
      const url = labelDestination(result.label);
      if (!url) throw providerError();
      return readPdf(await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(5000) }));
    },
  };
}

export function localShipping(): ShippingProvider {
  return {
    name: 'mock',
    originEvidence: JSON.stringify({ version: 1, provider: 'mock' }),
    async quote(destination, parcel) {
      const base = 8500 + Math.ceil(parcel.weight) * 500 + Number(destination.postal_code.at(0)) * 100;
      return [{ id: crypto.randomUUID(), carrier: 'mock', name: 'Paquetería simulada', service: 'Estándar', cents: base, days: 3 },
        { id: crypto.randomUUID(), carrier: 'mock', name: 'Paquetería simulada', service: 'Exprés', cents: base + 4000, days: 1 }];
    },
    async create(rate) { return { id: rate.id, rate: rate.id, tracking: 'QA-' + rate.id.slice(0, 8).toUpperCase(), label: 'mock' }; },
    async lookup(id) { return { id, rate: id, tracking: 'QA-' + id.slice(0, 8).toUpperCase(), label: 'mock', status: 'delivered', observed: new Date().toISOString() }; },
    async label({ tracking }) {
      if (!tracking || !trackingCode.test(tracking)) throw providerError();
      const stream = 'BT /F1 18 Tf 40 720 Td (Electro Shop - etiqueta DEMO ' + tracking + ') Tj ET';
      const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream'];
      let pdf = '%PDF-1.4\n';
      const offsets = objects.map((object, index) => { const offset = pdf.length; pdf += (index + 1) + ' 0 obj\n' + object + '\nendobj\n'; return offset; });
      return encoder.encode(pdf + 'xref\n0 6\n0000000000 65535 f \n' + offsets.map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('')
        + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF\n');
    },
  };
}
