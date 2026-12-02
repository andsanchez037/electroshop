import { loadProducts } from './catalog';
import { paymentReturnPage, trackingPage } from './checkout-paths';

export interface Settings { enabled: boolean; pickup: boolean; manual: boolean; simulatedProvider: boolean }
export interface Line { sku: string; name: string; quantity: number; unit_cents: number }
export interface Quote { currency: 'MXN'; subtotal_cents: number; total_cents: number; delivery_cents: number; items: Line[] }
export interface Order extends Quote {
  reference: string; payment: string; fulfillment: string; created_at: string; expires_at: string; resume_allowed: boolean; simulation?: boolean;
}

export class CheckoutError extends Error {
  constructor(readonly code: string, readonly status: number) { super(code); }
}

export async function checkoutRequest<T>(endpoint: 'commercial-checkout' | 'crear-pago', payload: object): Promise<T> {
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
        return { enabled: true, pickup: data.pickup === true, manual: data.manual === true, simulatedProvider: data.simulatedProvider === true };
      }).catch(() => disabled);
  }
  return probe;
}

export async function loadStoreProducts() {
  const [products, settings] = await Promise.all([loadProducts(), checkoutSettings()]);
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
const trackingKey = 'electroshop-tracking';
const paymentReturnKey = 'electroshop-payment-return';

function readTrackingToken(key: string) {
  try {
    const token = sessionStorage.getItem(key);
    return token && validToken.test(token) ? token : undefined;
  } catch { return undefined; }
}

function storeTrackingToken(key: string, token: string) {
  try {
    sessionStorage.setItem(key, token);
    return sessionStorage.getItem(key) === token;
  } catch { return false; }
}

export function trackingFragment() {
  const token = window.location.hash.slice(1);
  return validToken.test(token) ? token : undefined;
}

export function trackingToken() {
  const { hash, pathname, search } = window.location;
  const fromLink = trackingFragment();
  const isReturn = pathname === paymentReturnPage || pathname + '/' === paymentReturnPage;
  if (fromLink) {
    // Keep the fragment when storage is blocked so the explicit link survives a reload.
    const stored = storeTrackingToken(trackingKey, fromLink);
    if (stored || isReturn || search) history.replaceState({ electroshopTracking: 'manual' }, '', trackingPage + (stored ? '' : hash));
    return fromLink;
  }
  const paymentReturn = readTrackingToken(paymentReturnKey);
  // A fresh legacy callback can have no query. An explicit tracking view marks its history entry for reloads.
  const legacyReturn = !!paymentReturn && history.state?.electroshopTracking !== 'manual';
  if (isReturn || search || legacyReturn) {
    if (!isReturn || search) history.replaceState(null, '', paymentReturnPage);
    return paymentReturn;
  }
  return history.state?.electroshopTracking === 'manual' ? readTrackingToken(trackingKey) : undefined;
}

export function paymentRedirect(redirect: string, token: string) {
  const url = new URL(redirect, window.location.origin);
  if (url.username || url.password || url.hash) throw new CheckoutError('unavailable', 400);
  if (url.origin !== window.location.origin && (url.protocol !== 'https:' || url.port
    || !['www.mercadopago.com.mx', 'www.mercadopago.com', 'sandbox.mercadopago.com.mx', 'sandbox.mercadopago.com'].includes(url.hostname))) {
    throw new CheckoutError('unavailable', 400);
  }
  if (url.origin === window.location.origin && url.pathname !== paymentReturnPage && url.pathname !== trackingPage) throw new CheckoutError('unavailable', 400);
  if (!storeTrackingToken(paymentReturnKey, token)) {
    // A browser that rejects this write may still have an older capability in the slot.
    try { sessionStorage.removeItem(paymentReturnKey); } catch { /* The saved link is the recovery path. */ }
    if (readTrackingToken(paymentReturnKey)) throw new CheckoutError('payment_review', 409);
  }
  window.location.assign(url.href);
}
