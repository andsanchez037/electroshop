import { orderReferencePattern, paymentReturnPage, paymentReturnPath, preferenceIdPattern, trackingPage } from '../../src/data/checkout-paths.ts';
import {
  Failure, type Config, type Env, type Fetch, type Json, record, integer, string,
} from './commerce.ts';

export interface Option { id: string; url: string }
export interface Line { sku: string; name: string; quantity: number; unit_cents: number }
export interface Order {
  reference: string;
  payment: string;
  fulfillment: string;
  total_cents: number;
  delivery_cents: number;
  created_at: string;
  expires_at: string;
  items: Line[];
}
export interface Observation {
  id: string; reference: string | null; merchantReference: string | null; preference: string | null;
  merchantOrder: string | null; currency: string | null; cents: number | null; refund: number | null; state: string; observed: string;
}
export interface PaymentProvider {
  name: 'mock' | 'mercadopago';
  create(order: Order): Promise<Option>;
  recover(order: Order): Promise<Option | undefined>;
  payment(id: string): Promise<Observation>;
  redirect(url: string, id?: string): string;
}

const mxn = 'MXN';
export const referencePattern = orderReferencePattern;
export const paymentIdPattern = /^\d{1,20}$/;
const preferencePattern = preferenceIdPattern;
const timePattern = /^\d{4}-\d{2}-\d{2}T/;

function iso(value: unknown): string {
  const source = string(value, timePattern);
  const date = new Date(source);
  if (Number.isNaN(date.valueOf()) || !/(?:Z|[+-]\d{2}:\d{2})$/.test(source)) throw new Failure(502, 'provider_mismatch');
  return date.toISOString();
}

export function cents(value: unknown): number {
  const amount = typeof value === 'number' || typeof value === 'string' ? String(value) : '';
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(amount)) throw new Failure(502, 'provider_mismatch');
  const [major, minor = ''] = amount.split('.');
  return Number(major) * 100 + Number(minor.padEnd(2, '0'));
}

function identifier(value: unknown): string {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) throw new Failure(502, 'provider_mismatch');
  return string(typeof value === 'number' ? String(value) : value, paymentIdPattern);
}

function moneyLines(order: Order) {
  const items = order.items.map((line) => ({
    id: line.sku, title: line.name, quantity: line.quantity, unit_price: line.unit_cents / 100, currency_id: mxn,
  }));
  if (order.delivery_cents) items.push({
    id: 'ES-DELIVERY', title: 'Entrega manual', quantity: 1, unit_price: order.delivery_cents / 100, currency_id: mxn,
  });
  if (order.items.reduce((total, item) => total + item.quantity * item.unit_cents, order.delivery_cents) !== order.total_cents) {
    throw new Failure(503, 'temporarily_unavailable');
  }
  return items;
}

export interface ProviderConfig {
  accessToken: string; secret: string; merchant: string; live: boolean;
}

export function providerConfig(config: Config | undefined, env: Env): ProviderConfig | undefined {
  if (!config || config.mode === 'local' || env.MERCADOPAGO_ENVIRONMENT !== config.mode) return;
  const accessToken = env.MERCADOPAGO_ACCESS_TOKEN;
  const secret = env.MERCADOPAGO_WEBHOOK_SECRET;
  const merchant = env.MERCADOPAGO_MERCHANT_ID;
  const live = config.mode === 'live';
  // Checkout Pro issues APP_USR credentials to test sellers as well.
  const prefix = live ? /^APP_USR-/ : /^(?:APP_USR-|TEST-)/;
  if (!accessToken || !/^[\w-]{20,250}$/.test(accessToken)
    || !prefix.test(accessToken)
    || !secret || secret.length < 32 || secret === config.rateSecret || secret === config.expireSecret
    || !merchant || !paymentIdPattern.test(merchant)) return;
  return { accessToken, secret, merchant, live };
}

export function createMercadoPago(config: Config, credentials: ProviderConfig, fetcher: Fetch = fetch): PaymentProvider {
  const api = async (path: string, input?: Json): Promise<Json> => {
    try {
      const result = await fetcher('https://api.mercadopago.com' + path, {
        signal: AbortSignal.timeout(7000), redirect: 'error',
        headers: { authorization: 'Bearer ' + credentials.accessToken, 'content-type': 'application/json' },
        ...(input && { method: 'POST', body: JSON.stringify(input) }),
      });
      if (!result.ok) throw new Failure(503, 'provider_unavailable');
      return record(await result.json());
    } catch { throw new Failure(503, 'provider_unavailable'); }
  };
  const safeId = (value: unknown): string | null => {
    try { return identifier(value); } catch { return null; }
  };
  const safeReference = (value: unknown) => typeof value === 'string' && referencePattern.test(value) ? value : null;
  const amountOrNull = (value: unknown): number | null => {
    try { return cents(value); } catch { return null; }
  };

  async function merchantLink(payment: Json, id: string, reference: string | null) {
    // Search is only a fallback for a missing order ID. Only the canonical GET can prove membership.
    let orderId = safeId((payment.order as Json | undefined)?.id);
    if (!orderId && reference) {
      const search = await api('/merchant_orders/search?limit=2&external_reference=' + encodeURIComponent(reference));
      if (search.total === 1 && Array.isArray(search.elements) && search.elements.length === 1) {
        orderId = safeId(record(search.elements[0]).id);
      }
    }
    const absent = { preference: null, merchantReference: null, merchantOrder: null };
    if (!orderId) return absent;
    const order = await api('/merchant_orders/' + orderId);
    if (safeId(order.id) !== orderId || safeId((order.collector as Json | undefined)?.id) !== credentials.merchant
      || !Array.isArray(order.payments)
      || !order.payments.some((member: Json) => member && safeId(member.id) === id)
      || typeof order.preference_id !== 'string' || !preferencePattern.test(order.preference_id)) return absent;
    return { preference: order.preference_id, merchantReference: safeReference(order.external_reference), merchantOrder: orderId };
  }

  const redirect = (source: string, preferenceId?: string) => {
    let url: URL;
    try { url = new URL(source); } catch { throw new Failure(502, 'provider_mismatch'); }
    const liveHosts = ['www.mercadopago.com.mx', 'www.mercadopago.com'];
    const testHosts = ['sandbox.mercadopago.com.mx', 'sandbox.mercadopago.com'];
    const host = credentials.live ? liveHosts : testHosts;
    if (url.protocol !== 'https:' || !host.includes(url.hostname) || url.port || url.username || url.password
      || url.hash || !/^\/(?:mlm\/)?checkout\//.test(url.pathname)
      || (preferenceId && (url.searchParams.getAll('pref_id').length !== 1 || url.searchParams.get('pref_id') !== preferenceId))) {
      throw new Failure(502, 'provider_mismatch');
    }
    return url.href;
  };

  function validatePreference(value: Json, order: Order, expectedId: string, allowLegacyReturn = false): Option {
    const id = string(value.id, preferencePattern);
    const items = value.items;
    const back = record(value.back_urls);
    const expires = iso(value.expiration_date_to);
    const callbacks = [back.success, back.failure, back.pending];
    const validCallbacks = callbacks.every(url => url === config.origin + paymentReturnPath(order.reference))
      || (allowLegacyReturn && [trackingPage, paymentReturnPage]
        .some(path => callbacks.every(url => url === config.origin + path)));
    if (value.external_reference !== order.reference || identifier(value.collector_id) !== credentials.merchant
      || id !== expectedId || !Array.isArray(items) || !items.length
      || value.notification_url !== config.origin + '/.netlify/functions/webhook-mp?source_news=webhooks'
      || !validCallbacks
      || value.expires !== true || new Date(expires).valueOf() !== new Date(order.expires_at).valueOf()) {
      throw new Failure(502, 'provider_mismatch');
    }
    const amount = items.reduce((sum: number, raw: unknown) => {
      const item = record(raw);
      if (item.currency_id !== mxn) throw new Failure(502, 'provider_mismatch');
      return sum + integer(item.quantity, 1, 99) * cents(item.unit_price);
    }, 0);
    if (amount !== order.total_cents) throw new Failure(502, 'provider_mismatch');
    const url = credentials.live ? value.init_point : value.sandbox_init_point;
    return { id, url: redirect(string(url, /^https:\/\//), id) };
  }

  return {
    name: 'mercadopago', redirect,
    async create(order) {
      const returnUrl = config.origin + paymentReturnPath(order.reference);
      const response = await api('/checkout/preferences', {
        items: moneyLines(order), external_reference: order.reference,
        back_urls: { success: returnUrl, pending: returnUrl, failure: returnUrl },
        auto_return: 'approved', notification_url: config.origin + '/.netlify/functions/webhook-mp?source_news=webhooks',
        expires: true, expiration_date_from: new Date(order.created_at).toISOString(),
        expiration_date_to: new Date(order.expires_at).toISOString(),
      });
      const id = string(response.id, preferencePattern);
      return validatePreference(await api('/checkout/preferences/' + id), order, id);
    },
    async recover(order) {
      const response = await api('/checkout/preferences/search?external_reference=' + encodeURIComponent(order.reference));
      if (!Array.isArray(response.elements)) throw new Failure(502, 'provider_mismatch');
      if (response.elements.length === 0) return;
      if (response.elements.length !== 1 || response.total !== 1) throw new Failure(409, 'payment_review');
      const id = string(record(response.elements[0]).id, preferencePattern);
      return validatePreference(await api('/checkout/preferences/' + id), order, id, true);
    },
    async payment(id) {
      const result = await api('/v1/payments/' + string(id, paymentIdPattern));
      if (identifier(result.id) !== id || identifier(result.collector_id) !== credentials.merchant
        || result.live_mode !== credentials.live) throw new Failure(502, 'provider_mismatch');
      const reference = safeReference(result.external_reference);
      const currency = typeof result.currency_id === 'string' && /^[A-Z]{3}$/.test(result.currency_id) ? result.currency_id : null;
      const amount = amountOrNull(result.transaction_amount);
      const refund = amountOrNull(result.transaction_amount_refunded);
      let state = 'unknown';
      switch (result.status) {
        case 'approved': state = refund === 0 || refund === null ? 'approved' : refund === amount ? 'refunded' : 'partially_refunded'; break;
        case 'pending': case 'in_process': case 'rejected': case 'cancelled': case 'refunded': case 'charged_back':
          state = result.status; break;
        case 'authorized': state = 'in_process'; break;
        case 'in_mediation': state = 'disputed'; break;
      }
      return {
        id, reference, currency, ...await merchantLink(result, id, reference),
        cents: amount, refund, state, observed: iso(result.date_last_updated),
      };
    },
  };
}
