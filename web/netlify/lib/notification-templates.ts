import { integer, record, string, type Json } from './commerce.ts';
import { orderReferencePattern } from '../../src/data/checkout-paths.ts';

export const notificationCopy = {
  order_received: ['Recibimos tu pedido', 'Conserva el enlace privado que guardaste al preparar el pago. Ahí puedes consultar el estado.'],
  payment_pending: ['Tu pago está pendiente', 'Consulta el enlace privado para seguir la verificación antes de iniciar otro pago.'],
  payment_approved: ['Confirmamos tu pago', 'Puedes consultar el avance de tu pedido con tu enlace privado.'],
  payment_rejected: ['Tu pago fue rechazado', 'Consulta el estado del pedido con tu enlace privado antes de intentar otro pago.'],
  order_cancelled: ['Tu pedido fue cancelado', 'Consulta el enlace privado para ver el estado registrado.'],
  preparing: ['Estamos preparando tu pedido', 'Consulta el enlace privado para ver las novedades de la entrega.'],
  ready_pickup: ['Tu pedido está listo para recoger', 'Ten a la mano la referencia del pedido al recogerlo.'],
  dispatched: ['Tu pedido salió a entrega', 'Consulta el enlace privado para ver el avance de la entrega.'],
  tracking_available: ['Ya puedes consultar la guía de tu pedido', 'Usa el enlace privado para revisar el estado de la entrega.'],
  delivered: ['Confirmamos la entrega de tu pedido', 'Conserva la referencia del pedido para cualquier aclaración.'],
  delivery_exception: ['Hay una incidencia en tu entrega', 'Consulta el estado de la entrega con tu enlace privado.'],
  refund_verified: ['El proveedor confirmó el reembolso', 'Consulta el estado financiero en el enlace privado de tu pedido.'],
  partial_refund_verified: ['El proveedor confirmó un reembolso parcial', 'Consulta el estado financiero en el enlace privado de tu pedido.'],
} as const;
export type NotificationEvent = keyof typeof notificationCopy;
export type NotificationChannel = 'email' | 'whatsapp';
export interface NotificationJob { id: string; event: NotificationEvent; version: number; payload: Json; recipient: string }

const htmlCharacters: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value: string) => value.replace(/[&<>"']/g, character => htmlCharacters[character] ?? character);
const mxn = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', currencyDisplay: 'code' });

export function renderNotification(job: NotificationJob, origin: string, support?: string) {
  const entry = Object.hasOwn(notificationCopy, job.event) && notificationCopy[job.event];
  if (!entry || job.version !== 1) throw new Error('template_unavailable');
  const data = record(job.payload);
  const order = string(data.reference, orderReferencePattern);
  const total = mxn.format(integer(data.total_cents, 0, Number.MAX_SAFE_INTEGER) / 100);
  const tracking = typeof data.tracking === 'string' ? data.tracking : undefined;
  const title = job.event === 'delivered' && data.method === 'pickup' ? 'Confirmamos la recolección de tu pedido' : entry[0];
  const lines = [entry[1], 'Pedido ' + order, 'Total del pedido ' + total,
    ...(tracking ? ['Número de guía ' + tracking] : []), ...(support ? ['Atención al cliente ' + support] : [])];
  const site = new URL('/pedido/recuperar/', origin).href;
  const recover = 'Recupera tu enlace de seguimiento';
  return {
    subject: title + ' · ' + order,
    text: ['Electro Shop', title, ...lines, recover + ' ' + site].join('\n\n'),
    html: '<!doctype html><html lang="es-MX"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
      + '<body style="margin:0;background:#F9F9F8;color:#111111;font:16px Arial,sans-serif;line-height:1.5"><main style="box-sizing:border-box;max-width:620px;margin:0 auto;padding:24px">'
      + '<p style="color:#5940D0;font-weight:bold">Electro Shop</p><h1>' + escape(title) + '</h1>'
      + lines.map(line => '<p>' + escape(line) + '</p>').join('') + '<p><a style="color:#5940D0" href="' + escape(site) + '">' + recover + '</a></p></main></body></html>',
  };
}
