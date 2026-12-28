import { formatCents, lineTotal, subtotal, type Delivery, type ReviewedLine } from './cart';

export const whatsappNumberPattern = /^52\d{10}$/;
export const parseWhatsappNumber = (value: unknown) =>
  typeof value === 'string' && whatsappNumberPattern.test(value) ? value : undefined;
/** Número público de pedidos. Sin él, el checkout conserva la simulación. */
export const ordersWhatsapp = parseWhatsappNumber(import.meta.env.PUBLIC_ORDERS_WHATSAPP);

export interface WhatsappContact { name: string; zip: string; city: string }
export const whatsappLimits = { name: 100, zip: 5, city: 80 } as const;
const clean = (value: string, limit: number) => value.replace(/\s+/g, ' ').trim().slice(0, limit);

export function validateWhatsappContact(contact: WhatsappContact, method: Delivery) {
  const errors: Partial<Record<keyof WhatsappContact, string>> = {};
  if (!clean(contact.name, whatsappLimits.name)) errors.name = 'Escribe tu nombre.';
  if (method === 'shipping') {
    if (!/^\d{5}$/.test(contact.zip.trim())) errors.zip = 'Escribe un código postal mexicano de 5 dígitos.';
    if (!clean(contact.city, whatsappLimits.city)) errors.city = 'Escribe tu ciudad.';
  }
  return errors;
}

// Sin caracteres que se confundan al dictarlos: 0/O, 1/I/L.
const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const newFolio = () => 'ES-' + [...crypto.getRandomValues(new Uint8Array(6))].map(byte => alphabet[byte % alphabet.length]).join('');

export function whatsappMessage(lines: readonly ReviewedLine[], method: Delivery, contact: WhatsappContact, folio: string, names = true) {
  return [
    'Hola, quiero hacer este pedido:', '',
    ...lines.flatMap(({ sku, quantity, product }) => product
      ? [`• ${quantity} × ${names ? `${clean(product.name, 60)} (${sku})` : sku}: ${formatCents(lineTotal(product.price_cents, quantity))}`] : []),
    '', `*Subtotal: ${formatCents(subtotal(lines))} MXN*`, '',
    `Nombre: ${clean(contact.name, whatsappLimits.name)}`,
    method === 'shipping' ? `Entrega: envío a C.P. ${contact.zip.trim()}, ${clean(contact.city, whatsappLimits.city)}` : 'Entrega: recolección',
    `Folio: ${folio}`, '',
    method === 'shipping' ? '¿Me confirman existencias, costo de envío y forma de pago?' : '¿Me confirman existencias, lugar de recolección y forma de pago?',
  ].join('\n');
}

export function whatsappOrderUrl(number: string, lines: readonly ReviewedLine[], method: Delivery, contact: WhatsappContact, folio: string) {
  const link = (names: boolean) => `https://wa.me/${number}?text=${encodeURIComponent(whatsappMessage(lines, method, contact, folio, names))}`;
  const full = link(true);
  // Un carrito muy grande usa solo SKU para que el enlace no exceda lo que aceptan los navegadores.
  return full.length <= 6000 ? full : link(false);
}
