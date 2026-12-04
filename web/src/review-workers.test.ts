// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { catalogRefreshHandler, shippingTrackingHandler } from '../netlify/lib/review-workers';
import { recoveryRuntime, trackingRecoveryHandler, trackingRecoveryWorker } from '../netlify/lib/tracking-recovery';

const env = {
  COMMERCIAL_CHECKOUT_MODE: 'local', APP_BASE_URL: 'http://127.0.0.1:4321', COMMERCE_SUPABASE_URL: 'http://127.0.0.1:54321',
  COMMERCE_SUPABASE_PUBLISHABLE_KEY: 'fixture-public', COMMERCE_SUPABASE_SERVER_KEY: 'fixture-server',
  COMMERCE_RATE_SECRET: 'fixture-rate-key-for-synthetic-tests', COMMERCE_TAX_MODE: 'included', COMMERCE_PICKUP_ENABLED: 'true',
  TRACKING_RECOVERY_ENABLED: 'true', TRACKING_RECOVERY_KEY: 'a1'.repeat(32),
  TRACKING_RECOVERY_WORKER_SECRET: 'fixture-recovery-key-for-synthetic-tests', EMAIL_PROVIDER: 'mock',
  SHIPPING_TRACKING_WORKER_ENABLED: 'true', SHIPPING_TRACKING_WORKER_SECRET: 'fixture-tracking-key-for-synthetic-tests',
  SHIPPING_ENABLED: 'true', SHIPPING_ENVIRONMENT: 'local', SHIPPING_PROVIDER: 'mock',
  CATALOG_REFRESH_ENABLED: 'true', CATALOG_REFRESH_SECRET: 'fixture-catalog-key-for-synthetic-tests',
};
const site = env.APP_BASE_URL;
const id = '901f4f02-8c3f-4bef-8202-60e9373940a4';
const request = (data: object = {}, authorization?: string) => new Request(site, {
  method: 'POST', headers: { origin: site, 'content-type': 'application/json',
    ...(authorization && { authorization: 'Bearer ' + authorization }) }, body: JSON.stringify(data),
});
const params = (init?: RequestInit) => JSON.parse(String(init?.body));

describe('controlled background processing', () => {
  it('accepts indistinguishable recovery requests, protects hashes and rate limits, and requires a POST', async () => {
    const recovery = recoveryRuntime(env)!;
    let job: { p_id: string; p_sealed: string; p_hash: string } | undefined;
    let redeemed: string | undefined;
    let locked = false;
    const db = vi.fn<typeof fetch>(async (url, init) => {
      const input = params(init);
      if (String(url).endsWith('/commercial_rate_limit')) return Response.json(!(locked && input.p_limit === 3));
      if (String(url).endsWith('/tracking_recovery_issue')) {
        if (input.p_email === 'match@example.invalid') job = input;
        return Response.json(true);
      }
      if (String(url).endsWith('/tracking_recovery_mail_claim')) {
        const current = job;
        job = undefined;
        return Response.json(current ? { id: current.p_id, sealed: current.p_sealed, recipient: 'match@example.invalid' } : null);
      }
      const consume = !redeemed && input.p_hash === expectedHash;
      if (consume) redeemed = input.p_view_hash;
      return Response.json(consume);
    });
    const handler = trackingRecoveryHandler(recovery, db);
    const reference = 'ES-C0123456789ABCDE';
    const start = (email: string) => handler(request({ action: 'request', reference, email }), { ip: '127.0.0.2' });
    const matching = await start('MATCH@example.invalid');
    const incorrect = await start('wrong@example.invalid');
    expect([matching.status, incorrect.status]).toEqual([202, 202]);
    expect(await matching.text()).toEqual(await incorrect.text());
    expect(matching.headers.get('cache-control')).toContain('no-store');
    expect(matching.headers.get('referrer-policy')).toBe('no-referrer');
    const expectedHash = job!.p_hash;
    const ciphertext = job!.p_sealed;
    expect(ciphertext).toMatch(/^[a-f0-9]{184}$/);
    locked = true;
    expect((await start('wrong@example.invalid')).status).toBe(429);
    const send = vi.fn<typeof recovery.send>().mockResolvedValue(true);
    const worker = trackingRecoveryWorker({ ...recovery, send }, db);
    expect((await worker(request({}, 'wrong'))).status).toBe(401);
    expect(await (await worker(request({}, env.TRACKING_RECOVERY_WORKER_SECRET))).json()).toEqual({ processed: 1 });
    expect(await (await worker(request({}, env.TRACKING_RECOVERY_WORKER_SECRET))).json()).toEqual({ processed: 0 });
    const link = new URL(send.mock.calls[0]![2]);
    const token = link.hash.slice(1);
    expect(link.pathname).toBe('/pedido/recuperar/');
    expect(link.search).toBe('');
    expect(ciphertext).not.toContain(token);
    expect((await handler(new Request(site))).status).toBe(405);
    expect((await handler(request({ action: 'redeem', token }))).status).toBe(200);
    expect((await handler(request({ action: 'redeem', token }))).status).toBe(404);
    expect(JSON.stringify(db.mock.calls)).not.toContain(token);
  });

  it('uses one lease and a deterministic shipping provider, and refuses shared credentials', async () => {
    const db = vi.fn<typeof fetch>(async (_url, init) => Response.json(params(init).p_action === 'claim'
      ? { order_id: id, provider_id: id } : { updated: true }));
    const handle = shippingTrackingHandler(env, db);
    expect((await handle(request({}, env.CATALOG_REFRESH_SECRET))).status).toBe(401);
    expect((await shippingTrackingHandler({ ...env, SHIPPING_TRACKING_WORKER_SECRET: env.CATALOG_REFRESH_SECRET }, db)(request())).status).toBe(503);
    expect(db).not.toHaveBeenCalled();
    expect(await (await handle(request({}, env.SHIPPING_TRACKING_WORKER_SECRET))).json()).toEqual({ processed: 1 });
    const [claim, complete] = db.mock.calls.map(([, init]) => params(init));
    expect(claim).toMatchObject({ p_action: 'claim', p_environment: 'local' });
    expect(complete).toMatchObject({ p_action: 'complete', p_operation: claim.p_operation,
      p_order: id, p_data: { id, status: 'delivered', label_available: true } });
  });

  it('submits only a claimed catalog build, debounces duplicates, and keeps hook failure separate', async () => {
    let pending = false;
    const db = vi.fn<typeof fetch>(async (_url, init) => {
      const action = params(init).p_action;
      if (action !== 'claim') return Response.json({ state: action });
      if (pending) return Response.json({ state: 'cooldown' });
      pending = true;
      return Response.json({ state: 'claimed' });
    });
    const build = vi.fn<() => Promise<boolean>>().mockResolvedValue(false);
    const invoke = () => request({}, env.CATALOG_REFRESH_SECRET);
    expect((await catalogRefreshHandler(env, db)(invoke())).status).toBe(503);
    expect((await catalogRefreshHandler({ ...env, CONTEXT: 'deploy-preview', COMMERCIAL_CHECKOUT_MODE: 'live' }, db, build)(invoke())).status).toBe(503);
    expect(db).not.toHaveBeenCalled();
    const handle = catalogRefreshHandler(env, db, build);
    expect((await handle(request({}, env.SHIPPING_TRACKING_WORKER_SECRET))).status).toBe(401);
    const first = await handle(invoke());
    expect(first.status).toBe(503);
    expect(await first.json()).toEqual({ state: 'failed' });
    expect(await (await handle(invoke())).json()).toEqual({ state: 'cooldown' });
    expect(build).toHaveBeenCalledTimes(1);
    expect(db.mock.calls.map(([, init]) => params(init).p_action)).toEqual(['claim', 'failed', 'claim']);
  });
});
