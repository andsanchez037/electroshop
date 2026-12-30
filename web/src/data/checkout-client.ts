import { loadCachedProducts, loadProducts } from './catalog';
import { orderReferencePattern, paymentReturnPage, preferenceIdPattern, trackingPage } from './checkout-paths';
import type { PolicySet } from './business';

export interface Settings { enabled: boolean; pickup: boolean; manual: boolean; simulatedProvider: boolean; carrier?: boolean; whatsapp?: boolean; policies?: PolicySet }
export interface Line { sku: string; name: string; quantity: number; unit_cents: number }
export interface DeliveryChoice { id: string; name: string; service: string; days: number | null; cents: number; grant: string }
export interface Quote { currency: 'MXN'; subtotal_cents: number; total_cents: number; delivery_cents: number; items: Line[]; choices?: DeliveryChoice[] }
export interface ShippingProgress {
  status: string; carrier: string | null; tracking_number: string | null;
  dispatched_at: string | null; delivered_at: string | null;
}
export const shippingLabels: Record<string, string> = {
  ready: 'Listo para despacho', dispatched: 'Enviado', in_transit: 'En tránsito', out_for_delivery: 'En reparto',
  delivered: 'Entregado', exception: 'Incidencia de entrega', returned: 'Devuelto al remitente', picked_up: 'Recogido',
};
export interface Order extends Quote {
  reference: string; payment: string; fulfillment: string; created_at: string; expires_at: string; resume_allowed: boolean; simulation?: boolean;
  delivery_method?: 'manual' | 'pickup'; shipping?: ShippingProgress | null;
  shipping_carrier?: string; shipping_service?: string; estimated_days?: number | null;
}

export class CheckoutError extends Error {
  constructor(readonly code: string, readonly status: number) { super(code); }
}

export async function checkoutRequest<T>(endpoint: 'commercial-checkout' | 'crear-pago' | 'tracking-recovery', payload: object): Promise<T> {
  const response = await fetch('/.netlify/functions/' + endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    cache: 'no-store', referrerPolicy: 'no-referrer', credentials: 'same-origin', body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new CheckoutError(typeof body.error === 'string' ? body.error : 'unavailable', response.status);
  return body as T;
}

export const disabled: Settings = { enabled: false, pickup: false, manual: false, simulatedProvider: false };
let probe: Promise<Settings> | undefined;
let probeTime = 0;

export function checkoutSettings() {
  if (!probe || Date.now() - probeTime >= 10000) {
    probeTime = Date.now();
    probe = fetch('/commerce-settings.json', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
      .then(async (response) => {
        if (!response.ok) return disabled;
        const data = await response.json() as Partial<Settings>;
        if (data.enabled !== true) return disabled;
        return { enabled: true, pickup: data.pickup === true, manual: data.manual === true, simulatedProvider: data.simulatedProvider === true,
          carrier: data.carrier === true, whatsapp: data.whatsapp === true, policies: data.policies };
      }).catch(() => disabled);
  }
  return probe;
}

/** Existencias comerciales siempre frescas; solo la ficha pública puede venir de la caché. */
export const loadBrowseProducts = () => loadStoreProducts(loadCachedProducts);
export async function loadStoreProducts(load = loadProducts) {
  const [products, settings] = await Promise.all([load(), checkoutSettings()]);
  if (!settings.enabled) return products;
  const verified = products.filter((item) => item.catalogStatus === 'verified');
  const counters = new Map<string, number>();
  for (let i = 0; i < verified.length; i += 100) {
    const stock = await checkoutRequest<Record<string, number>>('commercial-checkout', {
      action: 'availability', skus: verified.slice(i, i + 100).map((item) => item.sku),
    });
    for (const [sku, count] of Object.entries(stock)) if (Number.isInteger(count) && count >= 0 && count <= 99) counters.set(sku, count);
  }
  return products.map((item) => ({ ...item, commercialStock: counters.get(item.sku) ?? 0 }));
}

interface Capability { token: string; key: string; cart: string }
const storageKey = 'electroshop-checkout';
const validToken = /^[a-f0-9]{64}$/;
export const trackingPath = (token: string) => trackingPage + '#' + token;
export function currentCapability(): Capability | undefined {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw || raw.length > 8192) return;
    const data = JSON.parse(raw) as Partial<Capability>;
    if (typeof data.token === 'string' && validToken.test(data.token)
      && typeof data.key === 'string' && typeof data.cart === 'string') return data as Capability;
  } catch { return; }
}
export function newCapability(cart: string): Capability {
  const random = crypto.getRandomValues(new Uint8Array(32));
  const token = [...random].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const value = { token, key: crypto.randomUUID(), cart };
  try { sessionStorage.setItem(storageKey, JSON.stringify(value)); } catch { /* Checkout can still show the tracking link. */ }
  return value;
}
export function forgetCapability() {
  try { sessionStorage.removeItem(storageKey); } catch { /* Safe if storage was unavailable. */ }
}
const paymentReturnKey = 'electroshop-payment-return';

interface ReturnContext { token: string; reference: string; preference: string }
export type PaymentRedirect = Omit<ReturnContext, 'token'> & { redirect: string };

function readPaymentReturn(): ReturnContext | undefined {
  try {
    const raw = sessionStorage.getItem(paymentReturnKey);
    if (!raw || raw.length > 512) return;
    const context = JSON.parse(raw) as ReturnContext;
    if (context && typeof context.token === 'string' && validToken.test(context.token)
      && typeof context.reference === 'string' && orderReferencePattern.test(context.reference)
      && typeof context.preference === 'string' && preferenceIdPattern.test(context.preference)) return context;
  } catch { return undefined; }
}

export function trackingFragment() {
  const token = window.location.hash.slice(1);
  return validToken.test(token) ? token : undefined;
}

export function trackingToken() {
  const { hash, pathname, search } = window.location;
  const fromLink = trackingFragment();
  const isReturn = pathname === paymentReturnPage || pathname + '/' === paymentReturnPage;
  if (fromLink && !isReturn && !search) {
    try {
      const entry = 'electroshop-tracking:' + crypto.randomUUID();
      sessionStorage.setItem(entry, fromLink);
      if (sessionStorage.getItem(entry) === fromLink) {
        history.replaceState({ electroshopTracking: 'manual', entry }, '', trackingPage);
      }
    } catch { /* The private fragment remains available when storage is blocked. */ }
    return fromLink;
  }
  if (search || isReturn) {
    const context = readPaymentReturn();
    const params = new URLSearchParams(search);
    const references = params.getAll('orden');
    const preferences = params.getAll('preference_id');
    const saved = history.state?.electroshopTracking === 'return' ? history.state : undefined;
    // Callback fields only gate the active capability. They cannot select a different one.
    const matches = context && (search
      ? (references.length === 1 ? references[0] === context.reference : references.length === 0 && preferences.length === 1)
        && (preferences.length === 0 || (preferences.length === 1 && preferences[0] === context.preference))
      : saved?.reference === context.reference && saved?.preference === context.preference);
    if (search || hash) history.replaceState(matches ? {
      electroshopTracking: 'return', reference: context.reference, preference: context.preference,
    } : null, '', paymentReturnPage);
    return matches ? context.token : undefined;
  }
  const entry = history.state?.electroshopTracking === 'manual' ? history.state.entry : undefined;
  if (hash || typeof entry !== 'string' || !/^electroshop-tracking:[a-f0-9-]{36}$/.test(entry)) return;
  try {
    const manual = sessionStorage.getItem(entry);
    return manual && validToken.test(manual) ? manual : undefined;
  } catch { return undefined; }
}

export function paymentRedirect({ redirect, reference, preference }: PaymentRedirect, token: string) {
  if (!validToken.test(token) || typeof reference !== 'string' || !orderReferencePattern.test(reference)
    || typeof preference !== 'string' || !preferenceIdPattern.test(preference) || typeof redirect !== 'string') {
    throw new CheckoutError('unavailable', 400);
  }
  const url = new URL(redirect, window.location.origin);
  if (url.username || url.password || url.hash) throw new CheckoutError('unavailable', 400);
  if (url.origin !== window.location.origin && (url.protocol !== 'https:' || url.port
    || !['www.mercadopago.com.mx', 'www.mercadopago.com', 'sandbox.mercadopago.com.mx', 'sandbox.mercadopago.com'].includes(url.hostname))) {
    throw new CheckoutError('unavailable', 400);
  }
  if (url.origin === window.location.origin && url.pathname !== paymentReturnPage && url.pathname !== trackingPage) throw new CheckoutError('unavailable', 400);
  const context = JSON.stringify({ token, reference, preference });
  try {
    sessionStorage.setItem(paymentReturnKey, context);
    if (sessionStorage.getItem(paymentReturnKey) !== context) throw new CheckoutError('payment_review', 409);
  } catch {
    try { sessionStorage.removeItem(paymentReturnKey); } catch { /* The saved link is the recovery path. */ }
    if (readPaymentReturn()) throw new CheckoutError('payment_review', 409);
  }
  window.location.assign(url.href);
}
