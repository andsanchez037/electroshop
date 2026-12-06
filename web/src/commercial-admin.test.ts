// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createCommercialAdminHandler } from '../netlify/lib/commercial-admin';
import { configFrom } from '../netlify/lib/commerce';
import type { PaymentRuntime } from '../netlify/lib/checkout-pro';

const site = 'http://127.0.0.1:4331';
const config = configFrom({
  COMMERCIAL_CHECKOUT_MODE: 'local', COMMERCIAL_CHECKOUT_ENABLED: 'true', APP_BASE_URL: site,
  COMMERCE_SUPABASE_URL: 'http://127.0.0.1:54321', COMMERCE_SUPABASE_PUBLISHABLE_KEY: 'public-fixture',
  COMMERCE_SUPABASE_SERVER_KEY: 'server-fixture', COMMERCE_RATE_SECRET: 'synthetic rate fixture '.repeat(2),
  COMMERCE_TAX_MODE: 'included', COMMERCE_PICKUP_ENABLED: 'true',
})!;
const actor = 'b1111111-1111-4111-8111-111111111111';
const other = 'b2222222-2222-4222-8222-222222222222';
const operation = 'b3333333-3333-4333-8333-333333333333';
const reference = 'ES-ABCDEF0123456789';
const json = (values: unknown) => Response.json(values);
const send = (data: Record<string, unknown>, authorized = true) => new Request(site + '/commercial-admin', {
  method: 'POST', headers: { origin: site, 'content-type': 'application/json',
    ...(authorized && { authorization: 'Bearer synthetic-administrator-session' }) },
  body: JSON.stringify(data),
});
const match = (fetcher: ReturnType<typeof vi.fn<typeof fetch>>, index: number) =>
  JSON.parse(String(fetcher.mock.calls[index]?.[1]?.body));
const authenticated = () => vi.fn<typeof fetch>().mockResolvedValueOnce(json(true)).mockResolvedValueOnce(json({ id: actor }));
const runtime = (): PaymentRuntime => ({
  config, webhookSecret: 'fixture unused for administration', enabled: false,
  provider: { name: 'mock', create: vi.fn(), recover: vi.fn(), redirect: vi.fn(),
    payment: vi.fn().mockResolvedValue({ id: '83', reference, merchantReference: reference, preference: 'fixture-pref', merchantOrder: '8', currency: 'MXN', state: 'approved', cents: 125, refund: 0, observed: '2026-11-30T15:00:00Z' }) },
});

describe('authorized commercial administration', () => {
  it('prevents anonymous administration before fetching sensitive records', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(json(true));
    expect((await createCommercialAdminHandler(config, undefined, fetcher)(send({ action: 'orders' }, false))).status).toBe(401);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('ignores a client-supplied actor and denies a revoked membership', async () => {
    const fetcher = authenticated().mockResolvedValueOnce(Response.json({ code: '42501' }, { status: 403 }));
    expect((await createCommercialAdminHandler(config, undefined, fetcher)(send({ action: 'detail', reference, actor: other }))).status).toBe(403);
    expect(match(fetcher, 2)).toMatchObject({ p_actor: actor, p_action: 'detail' });
  });
  it.each([{ start: '2026-02-30' }, { offset: 20001 }, { sort: 'custom' }])('rejects invalid list parameters', async (extra) => {
    const fetcher = authenticated();
    expect((await createCommercialAdminHandler(config, undefined, fetcher)(send({ action: 'orders', ...extra }))).status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('normalizes exact customer lookup and bounds the page', async () => {
    const fetcher = authenticated().mockResolvedValueOnce(json([]));
    const response = await createCommercialAdminHandler(config, undefined, fetcher)(send({
      action: 'customers', filter: '+52 (555) 000-1234', offset: 20, sort: 'oldest',
    }));
    expect(await response.json()).toEqual({ result: [], provider: false });
    expect(match(fetcher, 2).p_params).toEqual({ filter: '+525550001234', offset: 20, sort: 'oldest' });
  });
  it('records an authorized reconciliation and applies only provider data', async () => {
    const provider = runtime();
    const fetcher = authenticated().mockResolvedValueOnce(json({ reference })).mockResolvedValueOnce(json('recorded'));
    expect((await createCommercialAdminHandler(config, provider, fetcher)(send({
      action: 'reconcile', reference, operation, paymentId: '83', payment: 'paid', cents: 999,
    }))).status).toBe(200);
    expect(provider.provider.payment).toHaveBeenCalledExactlyOnceWith('83');
    expect(match(fetcher, 2)).toMatchObject({ p_actor: actor, p_action: 'reconcile_claim', p_reference: reference, p_operation: operation });
    expect(match(fetcher, 3)).toMatchObject({
      p_actor: actor, p_operation: operation, p_result: { reference, payment: '83', status: 'approved', cents: 125, preference: 'fixture-pref', merchant_order: '8' },
    });
  });
  it('records provider unavailability without inventing a payment state', async () => {
    const fetcher = authenticated().mockResolvedValueOnce(json({ reference })).mockResolvedValueOnce(json('failed'));
    const result = await createCommercialAdminHandler(config, undefined, fetcher)(send({ action: 'reconcile', reference, operation, paymentId: '83' }));
    expect(result.status).toBe(503);
    expect(match(fetcher, 3)).toEqual({ p_actor: actor, p_operation: operation, p_result: null });
  });
  it('rejects any manual financial operation', async () => {
    const fetcher = authenticated();
    const result = await createCommercialAdminHandler(config, runtime(), fetcher)(send({ action: 'mark_paid', reference, operation }));
    expect(result.status).toBe(400);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
