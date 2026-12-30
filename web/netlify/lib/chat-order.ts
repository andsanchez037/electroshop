import { trustedOrigin } from '../../src/data/business.ts';
import { formatCents } from '../../src/data/cart.ts';
import { body, Failure, field, handle, integer, jsonResponse, post, rate, record, rpc, string, uuid, type Config, type Context, type Env, type Fetch, type Json } from './commerce.ts';

export interface ChatOrderRuntime { config: Config; bot: string; chat: string }

/** Requiere solo la clave de servidor y Telegram. El origen y la URL pública ya existen en Netlify. */
export function chatOrderRuntime(env: Env): ChatOrderRuntime | undefined {
  const origin = trustedOrigin(env.APP_BASE_URL || env.URL);
  const db = trustedOrigin(env.COMMERCE_SUPABASE_URL || env.PUBLIC_SUPABASE_URL);
  const serverKey = env.COMMERCE_SUPABASE_SERVER_KEY;
  const bot = env.TELEGRAM_BOT_TOKEN ?? '';
  const chat = env.TELEGRAM_CHAT_ID ?? '';
  if (!origin || !db || !serverKey || serverKey.startsWith('sb_publishable_')
    || !/^\d{5,20}:[\w-]{30,100}$/.test(bot) || !/^-?\d{1,20}$/.test(chat)) return;
  return { bot, chat, config: { origin, db, serverKey, publicKey: '', rateSecret: env.COMMERCE_RATE_SECRET || serverKey,
    mode: 'live', pricing: { pickup: true, reservation_minutes: 20 } } };
}

export function mexicanPhone(value: unknown) {
  const digits = string(field(value, 40), /^\+?[\d ().-]+$/).replace(/\D/g, '');
  const match = /^(?:52)?1?(\d{10})$/.exec(digits);
  if (!match) throw new Failure(400, 'invalid_input');
  return '52' + match[1];
}

function chatOrder(input: Json) {
  if (input.method !== 'shipping' && input.method !== 'pickup') throw new Failure(400, 'invalid_input');
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 50) throw new Failure(400, 'invalid_input');
  return {
    folio: string(input.folio, /^ES-[2-9A-HJKMNP-Z]{6}$/), name: field(input.name, 100), phone: mexicanPhone(input.phone), method: input.method,
    ...(input.method === 'shipping' ? { zip: string(input.zip, /^\d{5}$/), city: field(input.city, 80) } : {}),
    items: input.items.map((line: unknown) => {
      const item = record(line);
      return { sku: string(item.sku, /^[A-Z0-9][A-Z0-9-]{0,49}$/), quantity: integer(item.quantity, 1, 9999) };
    }),
  };
}

interface Notice { id: string; folio: string; name: string; phone: string; method: string; zip: string | null; city: string | null;
  subtotal_cents: number; items: { sku: string; name: string; quantity: number; unit_cents: number }[] }

export function telegramText(order: Notice) {
  const build = (names: boolean) => [
    `🛒 Pedido nuevo ${order.folio}`, '',
    ...order.items.map(item => `• ${item.quantity} × ${names ? `${item.name.slice(0, 60)} (${item.sku})` : item.sku}: ${formatCents(item.unit_cents * item.quantity)}`),
    '', `Subtotal: ${formatCents(order.subtotal_cents)} MXN`, '',
    `Cliente: ${order.name}`, `Teléfono: +${order.phone}`,
    order.method === 'shipping' ? `Entrega: envío a C.P. ${order.zip}, ${order.city}` : 'Entrega: recolección', '',
    'Confirma existencias antes de cobrar.',
  ].join('\n');
  const full = build(true);
  return full.length <= 4000 ? full : build(false).slice(0, 4000);
}

async function notify({ bot, chat }: ChatOrderRuntime, order: Notice, fetcher: Fetch) {
  const greeting = `Hola ${order.name}, recibimos tu pedido ${order.folio} de Electro Shop.`;
  // La URL contiene el token: cualquier error se descarta sin registrarlo.
  try {
    const response = await fetcher(`https://api.telegram.org/bot${bot}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ chat_id: chat, text: telegramText(order), link_preview_options: { is_disabled: true },
        reply_markup: { inline_keyboard: [[{ text: 'Escribir al cliente', url: `https://wa.me/${order.phone}?text=${encodeURIComponent(greeting)}` }]] } }),
    });
    return response.ok && record(await response.json()).ok === true;
  } catch { return false; }
}

export function chatOrderHandler(runtime: ChatOrderRuntime | undefined, fetcher: Fetch = fetch) {
  return (request: Request, context: Context = {}) => handle(async () => {
    if (request.method === 'GET') return jsonResponse({ enabled: Boolean(runtime && new URL(request.url).origin === runtime.config.origin) });
    if (!runtime) throw new Failure(503, 'chat_orders_disabled');
    const { config } = runtime;
    post(request, config);
    await rate(config, context, 'chat-order', 5, fetcher);
    const input = await body(request, 8000);
    const key = string(input.key, uuid);
    const order = chatOrder(input);
    // Tope global por minuto: limita avisos falsos repartidos entre varias direcciones.
    await rate(config, { ip: 'global' }, 'chat-order-global', 30, fetcher);
    let notified = await rpc(config, 'chat_order_register', { p_key: key, p_order: order }, fetcher) === true;
    if (!notified) {
      const pending = await rpc(config, 'chat_order_claim', { p_key: key }, fetcher) as Notice[];
      const results = await Promise.all(pending.map(async item => {
        const sent = await notify(runtime, item, fetcher);
        // El aviso ya salió: un fallo al marcarlo solo puede repetirlo después.
        if (sent) await rpc(config, 'chat_order_notified', { p_key: item.id }, fetcher).catch(() => undefined);
        return sent && item.id === key;
      }));
      notified = results.includes(true);
    }
    return jsonResponse({ registered: true, notified });
  });
}
