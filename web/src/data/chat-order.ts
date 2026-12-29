import type { CartLine, Delivery } from './cart';

const endpoint = '/.netlify/functions/chat-order';
/** Consulta si la tienda registra pedidos. Sin respuesta, el pedido sigue solo por WhatsApp. */
export const chatOrdersEnabled = () => fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(4000) })
  .then(async response => response.ok && (await response.json() as { enabled?: unknown }).enabled === true).catch(() => false);

export interface ChatOrder { key: string; folio: string; name: string; phone: string; method: Delivery; zip?: string; city?: string; items: readonly CartLine[] }
/** `keepalive` permite terminar el envío aunque el teléfono cambie a WhatsApp. */
export const sendChatOrder = (order: ChatOrder) => fetch(endpoint, {
  method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store', referrerPolicy: 'no-referrer',
  credentials: 'same-origin', keepalive: true, body: JSON.stringify(order),
}).then(async response => response.ok && (await response.json() as { notified?: unknown }).notified === true).catch(() => false);
export const validPhone = (value: string) => /^(?:\+?52)?1?\d{10}$/.test(value.replace(/[ ().-]/g, ''));
