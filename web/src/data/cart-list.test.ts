import { expect, it } from 'vitest';
import { reconcileCart } from './cart';
import { cartCsv, cartText, listNotice } from './cart-list';
import type { Product } from './catalog';

const product: Product = { sku: 'QA-1', name: '=Cable "largo", rojo', category: 'energia', description: 'Prueba', price_cents: 1050, stock_demo: 9 };
const lines = reconcileCart([{ sku: 'QA-1', quantity: 3 }], [product]);

it('genera una lista legible con subtotal y aviso', () => {
  expect(cartText(lines)).toBe(`3 × =Cable "largo", rojo (QA-1): $31.50\nSubtotal: $31.50 MXN\n${listNotice}`);
});
it('genera CSV con comillas escapadas y sin fórmulas ejecutables', () => {
  expect(cartCsv(lines).split('\r\n').slice(1, 3)).toEqual([`"QA-1","'=Cable ""largo"", rojo",3,10.50,31.50`, ',,,Subtotal,31.50']);
});
