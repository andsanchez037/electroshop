import { formatCents, lineTotal, subtotal, type ReviewedLine } from './cart';

export const listNotice = 'Lista de referencia. No es una cotización formal ni aparta existencias.';
const pesos = (cents: number | bigint) => (Number(cents) / 100).toFixed(2);
// Las hojas de cálculo ejecutan como fórmula las celdas que empiezan con estos signos.
const cell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;

export function cartText(lines: readonly ReviewedLine[]) {
  const rows = lines.flatMap(({ product, quantity }) => product
    ? [`${quantity} × ${product.name} (${product.sku}): ${formatCents(lineTotal(product.price_cents, quantity))}`] : []);
  return [...rows, `Subtotal: ${formatCents(subtotal(lines))} MXN`, listNotice].join('\n');
}
export function cartCsv(lines: readonly ReviewedLine[]) {
  const rows = lines.flatMap(({ product, quantity }) => product
    ? [[cell(product.sku), cell(product.name), quantity, pesos(product.price_cents), pesos(lineTotal(product.price_cents, quantity))].join(',')] : []);
  return `\uFEFF${['SKU,Producto,Cantidad,Precio unitario MXN,Importe MXN', ...rows, `,,,Subtotal,${pesos(subtotal(lines))}`, cell(listNotice)].join('\r\n')}\r\n`;
}
