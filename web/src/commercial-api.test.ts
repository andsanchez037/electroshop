// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { configFrom, createCheckoutHandler, createExpiryHandler, createStockHandler } from '../netlify/lib/commerce';

const origin = 'http://127.0.0.1:4321';
const db = 'http://127.0.0.1:54321';
const settings = {
  COMMERCIAL_CHECKOUT_ENABLED: 'true', COMMERCIAL_CHECKOUT_MODE: 'local',
  APP_BASE_URL: origin, COMMERCE_SUPABASE_URL: db,
  COMMERCE_SUPABASE_PUBLISHABLE_KEY: 'synthetic-public', COMMERCE_SUPABASE_SERVER_KEY: 'synthetic-server',
  COMMERCE_RATE_SECRET: 'synthetic-rate-fixture-value'.padEnd(32, '-'),
  COMMERCE_EXPIRY_SECRET: 'synthetic-expiry-fixture-value'.padEnd(32, '-'),
  COMMERCE_TAX_MODE: 'included', COMMERCE_PICKUP_ENABLED: 'true', COMMERCE_MANUAL_DELIVERY_CENTS: '7500',
};
const config = configFrom(settings);
const product = '1a000000-0000-4000-8000-000000000000';
const id = '7a000000-0000-4000-8000-000000000000';

function request(value: unknown, headers: Record<string, string> = {}) {
  return new Request(origin + '/.netlify/functions/checkout', {
    method: 'POST', headers: { origin, 'content-type': 'application/json', ...headers }, body: JSON.stringify(value),
  });
}
const empty = (result: unknown) => Response.json(result);

describe('trusted commercial API', () => {
  it('requires explicit local activation and valid stock/delivery configuration', async () => {
    expect(config).toBeDefined();
    expect(configFrom({ ...settings, COMMERCIAL_CHECKOUT_MODE: 'live' })).toBeUndefined();
    expect(configFrom({ ...settings, COMMERCE_SUPABASE_URL: 'https://prod.example.invalid' })).toBeUndefined();
    expect(configFrom({ ...settings, COMMERCE_TAX_MODE: 'invented' })).toBeUndefined();
    expect(configFrom({ ...settings, COMMERCE_MANUAL_DELIVERY_CENTS: '-2' })).toBeUndefined();
    const fetcher = vi.fn<typeof fetch>();
    const result = await createCheckoutHandler(configFrom({}), fetcher)(new Request(origin));
    expect(await result.json()).toEqual({ enabled: false });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('filters tampering and personal fields from request pricing', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(empty(true)).mockResolvedValueOnce(empty({ total_cents: 125 }));
    const result = await createCheckoutHandler(config, fetcher)(request({
      action: 'quote', method: 'manual', items: [{ sku: 'SKU-A', quantity: 1, unit_cents: 1 }],
      total_cents: 1, delivery_cents: 1, email: 'no-quote@example.invalid',
    }), { ip: '127.0.0.1' });
    expect(result.status).toBe(200);
    expect(result.headers.get('cache-control')).toContain('no-store');
    expect(result.headers.get('referrer-policy')).toBe('no-referrer');
    expect(JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body))).toEqual({
      p_action: 'quote', p_token: null, p_key: null,
      p_request: { method: 'manual', items: [{ sku: 'SKU-A', quantity: 1 }] },
      p_config: { pickup: true, delivery_cents: 7500, reservation_minutes: 20 },
    });
    expect(fetcher.mock.calls[0]?.[1]?.body).not.toContain('127.0.0.1');
  });

  it.each([
    [{ origin: 'https://other.example.invalid' }, {}, 403],
    [{ 'content-type': 'text/plain' }, {}, 415],
    [{}, { action: 'get', token: 'short' }, 400],
    [{}, { action: 'quote', method: 'pickup', items: [{ sku: 'SKU-A', quantity: 1.1 }] }, 400],
    [{}, { action: 'quote', method: 'pickup', items: [{ sku: 'SKU-A', quantity: 1 }, { sku: 'SKU-A', quantity: 1 }] }, 400],
    [{}, { filler: 'x'.repeat(16001) }, 413],
  ])('rejects invalid request %j', async (headers, payload, status) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(empty(true));
    const result = await createCheckoutHandler(config, fetcher)(request(payload, headers));
    expect(result.status).toBe(status);
    expect(fetcher.mock.calls.every(([url]) => String(url).endsWith('/commercial_rate_limit'))).toBe(true);
  });

  it('denies abusive traffic and never forwards database errors', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(empty(false)).mockResolvedValueOnce(empty(true))
      .mockResolvedValueOnce(Response.json({ code: 'P0002', details: 'private placeholder' }, { status: 400 }));
    const get = () => request({ action: 'get', token: 'a'.repeat(64) });
    const handle = createCheckoutHandler(config, fetcher);
    expect((await handle(get())).status).toBe(429);
    const result = await handle(get());
    expect(result.status).toBe(404);
    expect(await result.json()).toEqual({ error: 'not_found' });
  });

  it('uses verified session identity and requires the database membership check', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(empty(true)).mockResolvedValueOnce(empty({ id }))
      .mockResolvedValueOnce(Response.json({ code: '42501' }, { status: 403 }));
    const result = await createStockHandler(config, fetcher)(request({
      product, operation: id, delta: 2, reason: 'Synthetic restock', actor: product,
    }, { authorization: 'Bearer synthetic-session-placeholder' }));
    expect(result.status).toBe(403);
    expect(fetcher.mock.calls[1]?.[0]).toBe(db + '/auth/v1/user');
    expect(JSON.parse(String(fetcher.mock.calls[2]?.[1]?.body)).p_actor).toBe(id);
  });

  it('expiry requires a separate service secret', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(empty(1));
    const expire = createExpiryHandler(config, fetcher);
    expect((await expire(request({}, { authorization: 'Bearer ' + settings.COMMERCE_RATE_SECRET }))).status).toBe(401);
    const result = await expire(request({}, { authorization: 'Bearer ' + settings.COMMERCE_EXPIRY_SECRET }));
    expect(await result.json()).toEqual({ released: 1 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
