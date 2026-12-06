// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { configFrom, createCheckoutHandler } from '../netlify/lib/commerce';
import { createCommercialAdminHandler } from '../netlify/lib/commercial-admin';
import { skydropx, packageProfile, mexicanDestination, ShipmentRejected, ShippingRateLimited } from '../netlify/lib/shipping-provider';
import { packCart, quoteShipping, selectedShipping, shippingRuntime } from '../netlify/lib/shipping';

const origin = 'http://127.0.0.1:4321';
const config = configFrom({ COMMERCIAL_CHECKOUT_ENABLED: 'true', COMMERCIAL_CHECKOUT_MODE: 'local', APP_BASE_URL: origin,
  COMMERCE_SUPABASE_URL: 'http://127.0.0.1:54321', COMMERCE_SUPABASE_PUBLISHABLE_KEY: 'fixture-client',
  COMMERCE_SUPABASE_SERVER_KEY: 'fixture-server', COMMERCE_RATE_SECRET: 'synthetic-rate-fixture-value-only',
  COMMERCE_TAX_MODE: 'included', COMMERCE_PICKUP_ENABLED: 'true' })!;
const profile = { weight_g: 800, length_cm: 18, width_cm: 12, height_cm: 9, consignment_note: '11111111', package_type: '4G' };
const env = { SHIPPING_ENABLED: 'true', SHIPPING_ENVIRONMENT: 'local', SHIPPING_PROVIDER: 'mock', SHIPPING_PACKAGE_PROFILES: JSON.stringify({ 'SKU-A': profile }) };
const mock = shippingRuntime(env, 'local')!;
const address = { postal_code: '82000', state: 'Sinaloa', municipality: 'Mazatlán', neighborhood: 'Centro', street: 'Prueba', exterior: '1' };
const input = { action: 'quote', method: 'carrier', items: [{ sku: 'SKU-A', quantity: 1 }], name: 'Cliente sintético', email: 'buyer@example.invalid', phone: '5555550123', address };
const operation = '53ac54bd-f197-481f-9524-a238c5515f10';
const reference = 'ES-ABCD0123ABCD0123';

const post = (data: object) => new Request(origin + '/test', { method: 'POST', headers: { origin, 'content-type': 'application/json',
  authorization: 'Bearer synthetic-administrator-fixture-token' }, body: JSON.stringify(data) });

describe('shipping quotes and provider configuration', () => {
  it('requires environment separation and verified package profiles', () => {
    expect(shippingRuntime(env, 'test')).toBeUndefined();
    expect(shippingRuntime({ ...env, SHIPPING_ENVIRONMENT: 'live' }, 'live')).toBeUndefined();
    expect(shippingRuntime({ ...env, SHIPPING_ENABLED: 'false' }, 'local')).toBeUndefined();
    expect(shippingRuntime({ ...env, SHIPPING_PACKAGE_PROFILES: '{' }, 'local')).toBeUndefined();
    expect(skydropx({}, 'test', fetch)).toBeUndefined();
  });

  it('binds the grant to normalized origin and sender without publishing private sender fields', async () => {
    const original = { postal_code: '82000', state: 'Sinaloa', municipality: 'Mazatlán', neighborhood: 'Centro',
      street1: 'Domicilio privado', name: 'Remitente', company: 'Empresa', phone: '5555550100', email: 'sender@example.invalid', reference: 'Almacén' };
    const settings = { ...env, SHIPPING_ENVIRONMENT: 'test', SHIPPING_PROVIDER: 'skydropx', SKYDROPX_CLIENT_ID: 'fixture',
      SKYDROPX_CLIENT_SECRET: 'fixture', SKYDROPX_ORIGIN_JSON: JSON.stringify(original) };
    const runtime = shippingRuntime(settings, 'test')!;
    const localProvider = { ...mock.provider, originEvidence: runtime.provider.originEvidence };
    const localRuntime = { ...runtime, provider: localProvider };
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ subtotal_cents: 100 }));
    const { choices } = await quoteShipping(config, localRuntime, input, fetcher);
    const shippingGrant = choices[0]!.grant;
    expect(JSON.stringify(choices)).not.toContain(original.street1);
    await expect(selectedShipping(config, localRuntime, { ...input, shippingGrant })).resolves.toBeDefined();
    for (const change of [{ postal_code: '82001' }, { municipality: 'Culiacán' }, { name: 'Nuevo remitente' }]) {
      const changed = shippingRuntime({ ...settings, SKYDROPX_ORIGIN_JSON: JSON.stringify({ ...original, ...change }) }, 'test')!;
      await expect(selectedShipping(config, { ...localRuntime, provider: { ...localProvider, originEvidence: changed.provider.originEvidence } },
        { ...input, shippingGrant })).rejects.toThrow('quote_changed');
    }
  });

  it('quotes the verified cart and binds the server amount to the selected rate and delivery address', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ subtotal_cents: 100, items: [{ sku: 'SKU-A' }] }));
    const { choices } = await quoteShipping(config, mock, { ...input, total: 1, shipping_cents: 0 }, fetcher);
    const [choice] = choices;
    expect(choice).toMatchObject({ cents: 9800, days: 3 });
    const shippingGrant = choice!.grant;
    const verified = await selectedShipping(config, mock, { ...input, shippingGrant });
    expect(verified.quote).toMatchObject({ cents: 9800, environment: 'local', provider: 'mock' });
    expect(verified.request).toMatchObject({ method: 'manual', shipping_rate: choice!.id });
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).p_request).toEqual({ method: 'manual', items: input.items });
    const change = shippingGrant.endsWith('0') ? '1' : '0';
    await expect(selectedShipping(config, mock, { ...input, shippingGrant: shippingGrant.slice(0, -1) + change })).rejects.toThrow('quote_changed');
    await expect(selectedShipping(config, mock, { ...input, shippingGrant, address: { ...address, postal_code: '82001' } })).rejects.toThrow('quote_changed');
  });

  it('calls no provider for missing or unverified package profiles', async () => {
    const provider = { ...mock.provider, quote: vi.fn<typeof mock.provider.quote>() };
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(true));
    const handler = createCheckoutHandler(config, fetcher, true, { ...mock, provider });
    const result = await handler(post({ ...input, items: [{ sku: 'REFERENCE', quantity: 1 }] }));
    expect(result.status).toBe(409);
    expect(await result.json()).toEqual({ error: 'package_unavailable' });
    expect(provider.quote).not.toHaveBeenCalled();
  });

  it('packs mixed SKUs and quantities in the smallest verified box with its complete tare', async () => {
    const small = { id: 'small', inner_cm: [20, 14, 20], outer_cm: [22, 16, 22], tare_g: 250, max_g: 2500, package_type: '4G' };
    const large = { id: 'large', inner_cm: [30, 20, 40], outer_cm: [32, 22, 42], tare_g: 500, max_g: 4000, package_type: '4G' };
    const profiles = { 'SKU-A': profile, 'SKU-B': { ...profile, weight_g: 450, height_cm: 4, package_type: '4C' } };
    const boxes = { ...env, SHIPPING_PACKAGE_PROFILES: JSON.stringify(profiles), SHIPPING_PACKAGING_PROFILES: JSON.stringify([large, small]) };
    const runtime = shippingRuntime(boxes, 'local')!;
    const items = [{ sku: 'SKU-B', quantity: 1 }, { sku: 'SKU-A', quantity: 2 }];
    expect(packCart(runtime, items)).toMatchObject({ profile: { weight: 2.55, length: 32, width: 22, height: 42 }, box: { id: 'large' } });
    expect(packCart(runtime, [{ sku: 'SKU-A', quantity: 1 }, items[0]!])).toMatchObject({ profile: { weight: 1.5 }, box: { id: 'small' } });
    expect(packCart(runtime, [{ sku: 'SKU-A', quantity: 5 }])).toBeUndefined();
    expect(packCart(runtime, [{ sku: 'SKU-A', quantity: 1 }, { sku: 'MISSING', quantity: 1 }])).toBeUndefined();
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ subtotal_cents: 125 }));
    const { choices } = await quoteShipping(config, runtime, { ...input, items }, fetcher);
    const shippingGrant = choices[0]!.grant;
    expect((await selectedShipping(config, runtime, { ...input, items: [...items].reverse(), shippingGrant })).quote.box)
      .toMatchObject({ id: 'large' });
    const changed = shippingRuntime({ ...boxes, SHIPPING_PACKAGE_PROFILES: JSON.stringify({ ...profiles,
      'SKU-B': { ...profiles['SKU-B'], length_cm: 17 } }) }, 'local');
    await expect(selectedShipping(config, changed, { ...input, items, shippingGrant })).rejects.toThrow('quote_changed');
    await expect(selectedShipping(config, runtime, { ...input, items: items.slice(1), shippingGrant })).rejects.toThrow('quote_changed');
  });

  it('distinguishes verified non-submission, provider denial, uncertain creation and rate limits', async () => {
    const skydropxEnv = { SKYDROPX_CLIENT_ID: 'fixture', SKYDROPX_CLIENT_SECRET: 'fixture', SKYDROPX_ORIGIN_JSON: JSON.stringify({ ...address,
      street1: 'Origen sintético', name: 'Remitente', company: 'QA', phone: '5555550100', email: 'sender@example.invalid', reference: 'Pruebas' }) };
    const auth = () => Response.json({ access_token: 'synthetic-access-token', expires_in: 7200 });
    const rate = { id: operation, carrier: 'example', name: 'QA', service: 'Synthetic', cents: 100, days: 1 };
    const create = (fetcher: typeof fetch) => skydropx(skydropxEnv, 'test', fetcher)!.create(rate, packageProfile(profile),
      { name: 'Prueba', email: 'buyer@example.invalid', phone: '5555550123' }, address);
    const stop = vi.fn<typeof fetch>().mockRejectedValue(new Error('OAuth unreachable'));
    await expect(create(stop)).rejects.toMatchObject({ evidence: 'not_submitted' });
    expect(stop).toHaveBeenCalledTimes(1);
    await expect(create(vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(new Response(null, { status: 401 }))))
      .rejects.toBeInstanceOf(ShipmentRejected);
    await expect(create(vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockRejectedValueOnce(new Error('No create response'))))
      .rejects.not.toBeInstanceOf(ShipmentRejected);
    const limitedFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'retry-after': '480' } }));
    await expect(skydropx(skydropxEnv, 'test', limitedFetch)!.lookup(operation)).rejects.toMatchObject({ retrySeconds: 480 });
    const until = new Date(Date.now() + 180_000).toUTCString();
    const datedFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(auth()).mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'retry-after': until } }));
    try { await skydropx(skydropxEnv, 'test', datedFetch)!.lookup(operation); throw new Error('Expected rate limit'); }
    catch (error) {
      expect(error).toBeInstanceOf(ShippingRateLimited);
      expect((error as ShippingRateLimited).retrySeconds).toBeGreaterThanOrEqual(178);
      expect((error as ShippingRateLimited).retrySeconds).toBeLessThanOrEqual(180);
    }
    expect(new ShippingRateLimited(60)).not.toBeInstanceOf(ShipmentRejected);
  });

  it('uses the Skydropx test host and serializes documented OAuth and quotation inputs', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ access_token: 'synthetic-access-token', expires_in: 7200 }))
      .mockResolvedValueOnce(Response.json({ id: operation, is_completed: true, rates: [{ id: operation, success: true, currency_code: 'MXN',
        shipment_creation_type: 'single', provider_name: 'qa', provider_display_name: 'Paquetería QA', provider_service_name: 'Prueba', total: '125.09', days: 2 }] }));
    const provider = skydropx({ SKYDROPX_CLIENT_ID: 'fixture', SKYDROPX_CLIENT_SECRET: 'fixture', SKYDROPX_ORIGIN_JSON: JSON.stringify({ ...address,
      street1: 'Origen sintético', name: 'Remitente', company: 'QA', phone: '5555550100', email: 'sender@example.invalid', reference: 'Pruebas' }) }, 'test', fetcher)!;
    await expect(provider.quote(mexicanDestination(address), packageProfile(profile))).resolves.toEqual([
      { id: operation, carrier: 'qa', name: 'Paquetería QA', service: 'Prueba', cents: 12509, days: 2 },
    ]);
    expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual(['https://sb-pro.skydropx.com/api/v1/oauth/token', 'https://sb-pro.skydropx.com/api/v1/quotations']);
    expect(String(fetcher.mock.calls[0]?.[1]?.body)).toContain('grant_type=client_credentials');
    expect(String(fetcher.mock.calls[1]?.[1]?.body)).not.toContain('sender@example.invalid');
    await expect(provider.label({ id: operation, label: 'https://invalid.example/label.pdf' })).rejects.toThrow('shipping_provider_unavailable');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe('administrative shipping attempts', () => {
  it('shares the tracking lease and records provider rate limits before responding', async () => {
    let busy = true;
    const lookup = vi.fn<typeof mock.provider.lookup>().mockRejectedValue(new ShippingRateLimited(480));
    const database = vi.fn<typeof fetch>(async (url, init) => {
      if (String(url).endsWith('/commercial_rate_limit')) return Response.json(true);
      if (String(url).endsWith('/auth/v1/user')) return Response.json({ id: operation });
      const body = JSON.parse(String(init?.body));
      if (String(url).endsWith('/shipping_tracking_manual_gate')) {
        if (body.p_action === 'claim') return Response.json(!busy);
        expect(body.p_delay).toBe(480);
        return Response.json(true);
      }
      return Response.json(body.p_action === 'details' ? { provider: 'mock', environment: 'local' }
        : { status: 'recorded', provider_id: operation });
    });
    const admin = createCommercialAdminHandler(config, undefined, database, { ...mock, provider: { ...mock.provider, lookup } });
    expect((await admin(post({ action: 'carrier_refresh', reference, operation }))).status).toBe(429);
    expect(lookup).not.toHaveBeenCalled();
    busy = false;
    expect((await admin(post({ action: 'carrier_refresh', reference, operation }))).status).toBe(429);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(database.mock.calls.some(([url, init]) => String(url).endsWith('/shipping_tracking_manual_gate')
      && JSON.parse(String(init?.body)).p_action === 'release')).toBe(true);
  });

  it('records ambiguous external responses and forbids repeating the external request', async () => {
    const create = vi.fn<typeof mock.provider.create>().mockRejectedValue(new Error('synthetic timeout'));
    const handlers: Record<string, unknown> = { details: { provider: 'mock', environment: 'local' }, claim: {
      send: true, rate: {}, profile: {}, contact: {}, address: {} }, failed: { status: 'review' } };
    const database = vi.fn<typeof fetch>(async (url, init) => {
      if (String(url).endsWith('/commercial_rate_limit')) return Response.json(true);
      if (String(url).endsWith('/auth/v1/user')) return Response.json({ id: operation });
      const body = JSON.parse(String(init?.body));
      return Response.json(handlers[body.p_action]);
    });
    const admin = createCommercialAdminHandler(config, undefined, database, { ...mock, provider: { ...mock.provider, create } });
    const result = await admin(post({ action: 'carrier_create', reference, operation }));
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({ error: 'shipping_review' });
    expect(database.mock.calls.some(([, init]) => String(init?.body).includes('"p_action":"failed"'))).toBe(true);
    handlers.claim = { send: false };
    expect((await admin(post({ action: 'carrier_create', reference, operation }))).status).toBe(409);
    expect(create).toHaveBeenCalledTimes(1);
  });
});
