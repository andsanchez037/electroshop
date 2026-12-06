// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPaymentHandler, createWebhookHandler, type PaymentRuntime } from '../netlify/lib/checkout-pro';
import { configFrom, hex, hmacKey } from '../netlify/lib/commerce';
import { createMercadoPago, providerConfig, type Observation, type Order, type PaymentProvider } from '../netlify/lib/mercado-pago';

const origin = 'http://127.0.0.1:4321';
const env = {
  COMMERCIAL_CHECKOUT_ENABLED: 'true', COMMERCIAL_CHECKOUT_MODE: 'local', APP_BASE_URL: origin,
  COMMERCE_SUPABASE_URL: 'http://127.0.0.1:54321', COMMERCE_SUPABASE_PUBLISHABLE_KEY: 'public-fixture',
  COMMERCE_SUPABASE_SERVER_KEY: 'server-fixture', COMMERCE_RATE_SECRET: 'synthetic rate fixture '.repeat(2),
  COMMERCE_TAX_MODE: 'included', COMMERCE_PICKUP_ENABLED: 'true',
};
const config = configFrom(env)!;
const order: Order = {
  reference: 'ES-ABCDEF0123456789', fulfillment: 'awaiting_payment', payment: 'pending',
  items: [{ sku: 'QA-FIXTURE', name: 'Fixture', quantity: 2, unit_cents: 125 }],
  created_at: '2027-01-01T13:00:00.000Z', expires_at: '2027-01-01T13:20:00.000Z', total_cents: 325, delivery_cents: 75,
};
const fixtures = {
  token: 'a'.repeat(64), key: 'a1234567-0000-4000-8000-000000000000', action: 'start',
  total: 325, method: 'pickup', name: 'Fixture', email: 'buyer@example.invalid', items: [{ sku: 'QA-FIXTURE', quantity: 2 }],
};
const option = { id: 'Synthetic-Pref-1', url: origin + '/pedido/' };
const ready = { state: 'ready', create: false, order, preference_id: option.id, checkout_url: option.url };
const observation: Observation = {
  id: '93', reference: order.reference, merchantReference: order.reference, preference: option.id, merchantOrder: '8', currency: 'MXN', cents: 325, refund: 0, state: 'approved', observed: '2027-01-01T13:01:00.000Z',
};
const respond = (value: unknown) => Response.json(value);
const post = (path: string, value: unknown, headers: HeadersInit = {}) => new Request(origin + path, {
  method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(value),
});
const calls = (fetcher: ReturnType<typeof vi.fn<typeof fetch>>) => fetcher.mock.calls.map(([url]) => String(url).split('/').at(-1));
const receivedAt = Date.parse('2027-01-01T13:02:00Z');
const secret = 'entirely synthetic webhook fixture';
let payment: ReturnType<typeof vi.fn<PaymentProvider['payment']>>;
let create: ReturnType<typeof vi.fn<PaymentProvider['create']>>;
let recover: ReturnType<typeof vi.fn<PaymentProvider['recover']>>;
let runtime: PaymentRuntime;
beforeEach(() => {
  payment = vi.fn<PaymentProvider['payment']>().mockResolvedValue(observation);
  create = vi.fn<PaymentProvider['create']>().mockResolvedValue(option);
  recover = vi.fn<PaymentProvider['recover']>().mockResolvedValue(option);
  runtime = { config, provider: { name: 'mock', create, recover, payment, redirect: (url) => url }, enabled: true, webhookSecret: secret };
});
async function signed({ timestamp = String(receivedAt), signature = '', bodyId = observation.id } = {}) {
  const key = await hmacKey(secret, ['sign']);
  const input = 'id:93;request-id:fixture-unique;ts:' + timestamp + ';';
  const hash = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input)));
  return post('/.netlify/functions/webhook-mp?data.id=93&type=payment', { type: 'payment', data: { id: bodyId }, status: 'ignored' }, {
    'x-request-id': 'fixture-unique', 'x-signature': 'ts=' + timestamp + ',v1=' + (signature || hash),
  });
}

describe('trusted Checkout Pro Functions', () => {
  it('keeps payments disabled unless a matching environment is explicitly configured', async () => {
    expect(providerConfig(config, {})).toBeUndefined();
    expect(configFrom({ ...env, COMMERCIAL_CHECKOUT_MODE: 'live' })).toBeUndefined();
    expect((await createPaymentHandler(undefined)(post('/pay', fixtures))).status).toBe(503);
  });
  it('accepts the documented test seller credential without treating the prefix as the environment', () => {
    const provider = {
      MERCADOPAGO_ENVIRONMENT: 'test', MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-' + 'synthetic'.repeat(3),
      MERCADOPAGO_WEBHOOK_SECRET: 'synthetic webhook signing fixture for tests', MERCADOPAGO_MERCHANT_ID: '22',
    };
    const test = { ...config, mode: 'test' as const };
    expect(providerConfig(test, provider)).toMatchObject({ live: false, merchant: '22' });
    expect(providerConfig(test, { ...provider, MERCADOPAGO_ACCESS_TOKEN: 'TEST-' + 'synthetic'.repeat(3) }))
      .toMatchObject({ live: false });
    expect(providerConfig(test, { ...provider, MERCADOPAGO_ENVIRONMENT: 'live' })).toBeUndefined();
    expect(providerConfig({ ...config, mode: 'live' }, {
      ...provider, MERCADOPAGO_ENVIRONMENT: 'live', MERCADOPAGO_ACCESS_TOKEN: 'TEST-' + 'synthetic'.repeat(3),
    })).toBeUndefined();
  });
  it('claims the DB order before requesting the hosted preference and only returns its redirect', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(true))
      .mockResolvedValueOnce(respond({ create: true, state: 'creating', order })).mockResolvedValueOnce(respond(ready));
    const result = await createPaymentHandler(runtime, fetcher)(post('/pay', fixtures));
    expect(create).toHaveBeenCalledExactlyOnceWith(order);
    expect(calls(fetcher)).toEqual(['commercial_rate_limit', 'checkout_pro_attempt', 'checkout_pro_attempt']);
    expect(await result.json()).toEqual({ reference: order.reference, redirect: option.url, preference: option.id });
  });
  it('reuses a durable preference for duplicate submits', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(true)).mockResolvedValueOnce(respond(ready));
    expect((await createPaymentHandler(runtime, fetcher)(post('/pay', fixtures))).status).toBe(200);
    expect(create).not.toHaveBeenCalled();
    expect(recover).not.toHaveBeenCalled();
  });
  it('recovers an ambiguous preference without issuing a second POST', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(true))
      .mockResolvedValueOnce(respond({ create: false, state: 'review', order })).mockResolvedValueOnce(respond(ready));
    expect((await createPaymentHandler(runtime, fetcher)(post('/pay', { action: 'resume', token: fixtures.token }))).status).toBe(200);
    expect(create).not.toHaveBeenCalled();
    expect(recover).toHaveBeenCalledExactlyOnceWith(order);
  });
  it.each(['timeout', 'preference persistence'])('keeps a durable review record when %s fails', async (scenario) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(true))
      .mockResolvedValueOnce(respond({ create: true, state: 'creating', order }));
    if (scenario === 'timeout') create.mockRejectedValueOnce(new Error('synthetic timeout'));
    else fetcher.mockRejectedValueOnce(new Error('synthetic database failure'));
    fetcher.mockResolvedValueOnce(respond({ state: 'review', order }));
    const result = await createPaymentHandler(runtime, fetcher)(post('/pay', fixtures));
    expect(await result.json()).toEqual({ error: 'payment_review' });
    const last = fetcher.mock.calls.at(-1);
    expect(JSON.parse(String(last?.[1]?.body))).toMatchObject({ p_action: 'review' });
  });
  it.each([{ email: 'invalid' }, { method: 'manual', phone: '12', address: {} }])('rejects malformed contact or address', async (extra) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(true));
    expect((await createPaymentHandler(runtime, fetcher)(post('/pay', { ...fixtures, ...extra }))).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });
  it('does not call the provider for a quote mismatch', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(true))
      .mockResolvedValueOnce(Response.json({ code: 'P0101' }, { status: 400 }));
    const result = await createPaymentHandler(runtime, fetcher)(post('/pay', { ...fixtures, total: 1, delivery_cents: 1 }));
    expect(await result.json()).toEqual({ error: 'quote_changed' });
    expect(create).not.toHaveBeenCalled();
  });
  it('honors a valid signature and acknowledges only after verified provider data is recorded', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(false)).mockResolvedValueOnce(respond('recorded'));
    const result = await createWebhookHandler(runtime, fetcher, () => receivedAt)(await signed());
    expect(result.status).toBe(200);
    expect(payment).toHaveBeenCalledExactlyOnceWith('93');
    expect(JSON.parse(String(fetcher.mock.calls.at(-1)?.[1]?.body))).toMatchObject({
      p_cents: 325, p_currency: 'MXN', p_payment: '93', p_status: 'approved', p_reference: order.reference,
      p_preference: option.id, p_merchant_order: '8', p_merchant_reference: order.reference,
    });
  });
  it('acknowledges a discrepancy only after the sanitized exception has been committed', async () => {
    payment.mockResolvedValueOnce({ ...observation, currency: 'USD', cents: 324 });
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(false)).mockResolvedValueOnce(respond('exception'));
    const result = await createWebhookHandler(runtime, fetcher, () => receivedAt)(await signed());
    expect(result.status).toBe(200);
    expect(JSON.parse(String(fetcher.mock.calls.at(-1)?.[1]?.body))).toMatchObject({ p_currency: 'USD', p_cents: 324 });
  });
  it('leaves an unassociated observation unacknowledged for retry', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(false)).mockResolvedValueOnce(respond('unassociated'));
    expect((await createWebhookHandler(runtime, fetcher, () => receivedAt)(await signed())).status).toBe(503);
  });
  it('rejects forged signatures and body IDs without calling the provider', async () => {
    const fetcher = vi.fn<typeof fetch>();
    const webhook = createWebhookHandler(runtime, fetcher, () => receivedAt);
    expect((await webhook(await signed({ signature: 'f'.repeat(64) }))).status).toBe(401);
    expect((await webhook(await signed({ bodyId: '94' }))).status).toBe(400);
    expect(payment).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('acknowledges recorded duplicates but refuses unknown old replays', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(true)).mockResolvedValueOnce(respond(false));
    const webhook = createWebhookHandler(runtime, fetcher, () => receivedAt + 7200000);
    expect((await webhook(await signed())).status).toBe(200);
    expect((await webhook(await signed())).status).toBe(401);
    expect(payment).not.toHaveBeenCalled();
  });
  it.each([['P0002', 404], ['23514', 400], ['08006', 503]] as const)(
    'does not acknowledge events that could not be recorded (%s)', async (code, status) => {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(false))
        .mockResolvedValueOnce(Response.json({ code }, { status: 400 }));
      expect((await createWebhookHandler(runtime, fetcher, () => receivedAt)(await signed())).status).toBe(status);
    },
  );
});

describe('Mercado Pago HTTP adapter with synthetic transport', () => {
  const site = 'https://store.example.invalid';
  const providerEnv = { live: false, accessToken: 'synthetic-unused', secret, merchant: '22' };
  const sample = {
    id: 93, order: { id: 8, type: 'mercadopago' }, collector_id: 22, currency_id: 'MXN', external_reference: order.reference, live_mode: false,
    transaction_amount: 3.25, transaction_amount_refunded: 0, status: 'approved', date_last_updated: observation.observed,
  };
  const merchantOrder = { id: 8, collector: { id: 22 }, payments: [{ id: 93 }], preference_id: option.id, external_reference: order.reference };
  it.each([
    ['pending', 0, 'pending'], ['approved', 1.25, 'partially_refunded'], ['refunded', 3.25, 'refunded'],
    ['in_mediation', 0, 'disputed'], ['charged_back', 0, 'charged_back'], ['rejected', 0, 'rejected'],
  ])('normalizes the verified status %s', async (status, transaction_amount_refunded, expected) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond({ ...sample, status, transaction_amount_refunded }))
      .mockResolvedValueOnce(respond(merchantOrder));
    const result = await createMercadoPago({ ...config, origin: site }, providerEnv, fetcher).payment('93');
    expect(result.state).toBe(expected);
  });
  it.each([{ collector_id: 23 }, { id: 94 }, { live_mode: true }])('rejects another merchant, environment or payment %j', async (extra) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond({ ...sample, ...extra }));
    await expect(createMercadoPago({ ...config, origin: site }, providerEnv, fetcher).payment('93')).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('preserves sanitized financial deviations for the anchored database check', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(respond({ ...sample, currency_id: 'USD', external_reference: 'raw private text', transaction_amount: 0.001 }))
      .mockResolvedValueOnce(respond(merchantOrder));
    expect(await createMercadoPago({ ...config, origin: site }, providerEnv, fetcher).payment('93'))
      .toMatchObject({ currency: 'USD', reference: null, cents: null, merchantReference: order.reference, preference: option.id });
    expect(fetcher.mock.calls[1]?.[0]).toBe('https://api.mercadopago.com/merchant_orders/8');
  });
  it.each([{ payments: [{ id: 94 }] }, { collector: { id: 23 } }, { id: 9 }])(
    'withholds association when the canonical merchant order conflicts %j', async (bad) => {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond(sample)).mockResolvedValueOnce(respond({ ...merchantOrder, ...bad }));
      expect(await createMercadoPago({ ...config, origin: site }, providerEnv, fetcher).payment('93'))
        .toMatchObject({ preference: null, merchantOrder: null });
    },
  );
  it('verifies a unique search result with a separate canonical merchant order GET', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond({ ...sample, order: null }))
      .mockResolvedValueOnce(respond({ elements: [{ id: 8 }], total: 1 })).mockResolvedValueOnce(respond(merchantOrder));
    expect(await createMercadoPago({ ...config, origin: site }, providerEnv, fetcher).payment('93'))
      .toMatchObject({ preference: option.id, merchantOrder: '8' });
    expect(fetcher.mock.calls[1]?.[0]).toContain('/merchant_orders/search?limit=2&external_reference=');
  });
  it('does not infer a preference from ambiguous merchant order search results', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond({ ...sample, order: null }))
      .mockResolvedValueOnce(respond({ elements: [{ id: 8 }, { id: 9 }], total: 2 }));
    expect(await createMercadoPago({ ...config, origin: site }, providerEnv, fetcher).payment('93'))
      .toMatchObject({ preference: null, merchantOrder: null });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('sends server amounts and verified callback URLs and rejects an unrelated redirect host', async () => {
    const callback = site + '/pedido/retorno/?orden=' + order.reference;
    const preference = {
      id: option.id, external_reference: order.reference, collector_id: 22, expires: true, expiration_date_to: order.expires_at,
      items: [{ currency_id: 'MXN', unit_price: 3.25, quantity: 1 }],
      back_urls: { success: callback, pending: callback, failure: callback },
      notification_url: site + '/.netlify/functions/webhook-mp?source_news=webhooks',
      sandbox_init_point: 'https://other.example.invalid/checkout/pay?pref_id=' + option.id,
    };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(respond({ id: option.id })).mockResolvedValueOnce(respond(preference));
    await expect(createMercadoPago({ ...config, origin: site }, providerEnv, fetcher).create(order)).rejects.toThrow('provider_mismatch');
    const payload = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    expect(payload.items).toEqual([
      { id: 'QA-FIXTURE', title: 'Fixture', quantity: 2, unit_price: 1.25, currency_id: 'MXN' },
      { id: 'ES-DELIVERY', title: 'Entrega manual', quantity: 1, unit_price: 0.75, currency_id: 'MXN' },
    ]);
    expect(payload.back_urls).toEqual(preference.back_urls);
  });
  it('accepts only the canonical preference tagged with the internal order reference and redirects test buyers to sandbox', async () => {
    const callback = site + '/pedido/retorno/?orden=' + order.reference;
    const preference = {
      id: option.id, external_reference: order.reference, collector_id: 22, expires: true,
      expiration_date_to: order.expires_at, items: [{ currency_id: 'MXN', unit_price: 3.25, quantity: 1 }],
      back_urls: { success: callback, pending: callback, failure: callback },
      notification_url: site + '/.netlify/functions/webhook-mp?source_news=webhooks',
      init_point: 'https://www.mercadopago.com.mx/checkout/pay?pref_id=' + option.id,
      sandbox_init_point: 'https://sandbox.mercadopago.com.mx/checkout/pay?pref_id=' + option.id,
    };
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(respond({ id: option.id })).mockResolvedValueOnce(respond(preference))
      .mockResolvedValueOnce(respond({ id: option.id })).mockResolvedValueOnce(respond({
        ...preference, back_urls: { ...preference.back_urls, failure: site + '/pedido/retorno/?orden=ES-0000000000000002' },
      }));
    const provider = createMercadoPago({ ...config, origin: site }, providerEnv, fetcher);
    await expect(provider.create(order)).resolves.toEqual({ id: option.id, url: preference.sandbox_init_point });
    await expect(provider.create(order)).rejects.toThrow('provider_mismatch');
    expect(() => provider.redirect(preference.init_point, option.id)).toThrow('provider_mismatch');
  });
  it('recovers old preferences only when all return URLs match the trusted legacy route', async () => {
    const legacy = site + '/pedido/';
    const preference = {
      id: option.id, external_reference: order.reference, collector_id: 22, expires: true,
      expiration_date_to: order.expires_at, items: [{ currency_id: 'MXN', unit_price: 3.25, quantity: 1 }],
      back_urls: { success: legacy, pending: legacy, failure: legacy },
      notification_url: site + '/.netlify/functions/webhook-mp?source_news=webhooks',
      sandbox_init_point: 'https://sandbox.mercadopago.com.mx/checkout/pay?pref_id=' + option.id,
    };
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(respond({ total: 1, elements: [{ id: option.id }] }))
      .mockResolvedValueOnce(respond(preference))
      .mockResolvedValueOnce(respond({ total: 1, elements: [{ id: option.id }] }))
      .mockResolvedValueOnce(respond({ ...preference, back_urls: { ...preference.back_urls, pending: site + '/pedido/retorno/' } }));
    const provider = createMercadoPago({ ...config, origin: site }, providerEnv, fetcher);
    await expect(provider.recover(order)).resolves.toEqual({ id: option.id, url: preference.sandbox_init_point });
    await expect(provider.recover(order)).rejects.toThrow('provider_mismatch');
  });
});
