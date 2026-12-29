// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { chatOrderHandler, chatOrderRuntime, mexicanPhone, telegramText } from '../netlify/lib/chat-order';

const site = 'https://shop.example.invalid';
const token = '1234567:' + 'a'.repeat(35);
const env = { URL: site, PUBLIC_SUPABASE_URL: 'https://db.example.invalid', COMMERCE_SUPABASE_SERVER_KEY: 'fixture-server', TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: '99' };
const key = '901f4f02-8c3f-4bef-8202-60e9373940a4';
const input = { key, folio: 'ES-ABC234', name: 'Ana', phone: '669 000 0000', method: 'shipping', zip: '82000', city: 'Mazatlán', items: [{ sku: 'QA-1', quantity: 2, unit_cents: 1 }] };
const notice = { id: key, folio: 'ES-ABC234', name: 'Ana', phone: '526690000000', method: 'shipping', zip: '82000', city: 'Mazatlán', subtotal_cents: 25000,
  items: [{ sku: 'QA-1', name: 'Pieza <b>', quantity: 2, unit_cents: 12500 }] };
const request = (data: object, origin = site) => new Request(site + '/.netlify/functions/chat-order', {
  method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(data) });

function backend({ telegram = true, allowed = true, notified = false } = {}) {
  const calls: { path: string; data: Record<string, unknown> }[] = [];
  const fetcher = vi.fn<typeof fetch>(async (url, init) => {
    const path = String(url).split('/').at(-1)!;
    calls.push({ path, data: JSON.parse(String(init?.body)) });
    if (path === 'commercial_rate_limit') return Response.json(allowed);
    if (path === 'chat_order_register') return Response.json(notified);
    if (path === 'chat_order_claim') return Response.json([notice]);
    if (path === 'sendMessage') {
      if (!telegram) throw new Error('fallo con ' + String(url));
      return Response.json({ ok: true });
    }
    return Response.json(true);
  });
  return { calls, fetcher, paths: () => calls.map(call => call.path) };
}

describe('registro de pedidos por chat', () => {
  it('se mantiene apagado sin configuración completa y en vistas previas', async () => {
    for (const name of Object.keys(env)) expect(chatOrderRuntime({ ...env, [name]: '' })).toBeUndefined();
    const probe = (origin: string) => chatOrderHandler(chatOrderRuntime(env))(new Request(origin + '/x')).then(response => response.json());
    expect(await probe(site)).toEqual({ enabled: true });
    expect(await probe('https://preview.example.invalid')).toEqual({ enabled: false });
    expect((await chatOrderHandler(undefined)(request(input))).status).toBe(503);
  });
  it('normaliza teléfonos mexicanos', () => {
    for (const phone of ['6690000000', '+52 669 000 0000', '521 669 000 0000', '(669) 000-0000']) expect(mexicanPhone(phone)).toBe('526690000000');
    for (const phone of ['669000', '+1 555 555 01234 5', 'abc', '']) expect(() => mexicanPhone(phone)).toThrow();
  });
  it('registra, avisa y descarta precios del navegador', async () => {
    const server = backend();
    const response = await chatOrderHandler(chatOrderRuntime(env), server.fetcher)(request(input), { ip: '127.0.0.2' });
    expect(await response.json()).toEqual({ registered: true, notified: true });
    expect(server.paths()).toEqual(['commercial_rate_limit', 'commercial_rate_limit', 'chat_order_register', 'chat_order_claim', 'sendMessage', 'chat_order_notified']);
    expect(server.calls[2]!.data.p_order).toMatchObject({ phone: '526690000000', items: [{ sku: 'QA-1', quantity: 2 }] });
    expect(JSON.stringify(server.calls[2]!.data)).not.toContain('unit_cents');
    expect(server.calls[4]!.data).toMatchObject({ chat_id: '99' });
    expect(server.calls[4]!.data.parse_mode).toBeUndefined();
    expect(JSON.stringify(server.calls[4]!.data.reply_markup)).toContain('https://wa.me/526690000000');
  });
  it('conserva el pedido si Telegram falla y no expone el token', async () => {
    const server = backend({ telegram: false });
    const text = await (await chatOrderHandler(chatOrderRuntime(env), server.fetcher)(request(input))).text();
    expect(JSON.parse(text)).toEqual({ registered: true, notified: false });
    expect(text).not.toContain(token);
    expect(server.paths()).not.toContain('chat_order_notified');
  });
  it('no repite avisos y rechaza origen, exceso y datos inválidos', async () => {
    const repeated = backend({ notified: true });
    expect(await (await chatOrderHandler(chatOrderRuntime(env), repeated.fetcher)(request(input))).json()).toEqual({ registered: true, notified: true });
    expect(repeated.paths()).not.toContain('sendMessage');
    const run = (data: object, origin?: string, allowed = true) => chatOrderHandler(chatOrderRuntime(env), backend({ allowed }).fetcher)(request(data, origin)).then(response => response.status);
    expect(await run(input, 'https://other.example.invalid')).toBe(403);
    expect(await run(input, site, false)).toBe(429);
    for (const change of [{ phone: '1' }, { zip: 'x' }, { name: 'a\nb' }, { items: [] }, { folio: 'x' }, { method: 'manual' }]) expect(await run({ ...input, ...change })).toBe(400);
  });
  it('arma un aviso dentro del límite de Telegram', () => {
    expect(telegramText(notice)).toContain('• 2 × Pieza <b> (QA-1): $250.00');
    const items = Array.from({ length: 50 }, (_, i) => ({ sku: 'QA-LARGO-' + i, name: 'x'.repeat(150), quantity: 1, unit_cents: 100 }));
    const text = telegramText({ ...notice, items });
    expect(text.length).toBeLessThanOrEqual(4000);
    expect(text).toContain('QA-LARGO-49');
    expect(text).toContain('Teléfono');
  });
});
