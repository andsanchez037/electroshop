import { describe, expect, it } from 'vitest';
import { categories, filterProducts, findProduct, formatPrice, products, productUrl } from './catalog';
import { productType, productTypes } from './catalog-extra.ts';

describe('Contrato del catálogo demo', () => {
  it('clasifica cada producto en un tipo de su propia categoría', () => {
    for (const product of products) expect(productType(product.sku)?.category, product.sku).toBe(product.category);
    for (const type of productTypes) expect(filterProducts(products, '', '', false, { type: type.id }).length, type.id).toBeGreaterThan(0);
    expect(productType('toString')).toBeUndefined();
  });
  it('filtra por tipo, rango de precio incluyente y favoritos', () => {
    const skus = (...filters: Parameters<typeof filterProducts> extends [unknown, ...infer Rest] ? Rest : never) =>
      filterProducts(products, ...filters).map(product => product.sku);
    expect(skus('', '', false, { type: 'pantallas' })).toEqual(['ES-D018', 'ES-D021', 'ES-LCD2004', 'ES-TM1637', 'ES-MAX7219', 'ES-OLED13', 'ES-TFT18']);
    expect(skus('', '', false, { minCents: 24900, maxCents: 25900 })).toEqual(['ES-D001', 'ES-H015', 'ES-NEMA17', 'ES-PINZA-PONCH']);
    expect(skus('', '', false, { minCents: 200, maxCents: 100 })).toEqual([]);
    expect(skus('', '', false, { skus: ['ES-E001', 'NO-EXISTE'] })).toEqual(['ES-E001']);
    expect(skus('', '', false, { skus: [] })).toEqual([]);
  });
  it('encuentra palabras separadas, en cualquier orden y por descripción', () => {
    const skus = (query: string) => filterProducts(products, query).map(product => product.sku);
    expect(skus('placa desarrollo')[0]).toBe('ES-D001');
    expect(skus('aurora sensor')).toEqual(['ES-D004']);
    expect(skus('cables 40')).toEqual(['ES-D003', 'ES-MAC-D40', 'ES-DUPONT-MM', 'ES-DUPONT-MH', 'ES-DUPONT-HH']);
    expect(skus('arduino')).toEqual(['ES-D005', 'ES-D006', 'ES-MEGA2560', 'ES-LEONARDO', 'ES-PROMINI']);
    expect(skus('resistencia 4.7')[0]).toBe('ES-RES-4K7');
    expect(skus('cables para puente')).toEqual(['ES-D003']);
    expect(skus('pilas aa')).toEqual(['ES-E002', 'ES-E020', 'ES-CARG-AA', 'ES-PILA-AA', 'ES-PILA-AAA']);
    expect(skus('sensor inexistente')).toEqual([]);
  });
  it('contiene 420 SKU únicos en cuatro categorías y conserva los 16 originales', () => {
    expect(products).toHaveLength(420);
    expect(products.slice(0, 16).map(product => product.sku)).toEqual(['C', 'D', 'H', 'E'].flatMap(letter => [1, 2, 3, 4].map(n => `ES-${letter}00${n}`)));
    expect(new Set(products.map(p => p.sku)).size).toBe(420);
    expect(categories.map(category => filterProducts(products, '', category.id).length)).toEqual([211, 104, 50, 55]);
    for (const product of products) {
      expect(Number.isInteger(product.price_cents) && product.price_cents >= 0).toBe(true);
      expect(Number.isInteger(product.stock_demo) && product.stock_demo >= 0).toBe(true);
      expect(categories.some(category => category.id === product.category)).toBe(true);
    }
  });
  it('busca por nombre sin acentos, mayúsculas ni espacios externos', () => {
    expect(filterProducts(products, '  PRECISION  ').map(p => p.sku)).toEqual(['ES-H004', 'ES-H011', 'ES-NEMA17', 'ES-CUTTER']);
  });
  it('busca SKU parcial o completo sin distinguir mayúsculas', () => {
    expect(filterProducts(products, 'es-d')).toHaveLength(38);
    expect(filterProducts(products, ' es-d001 ')).toHaveLength(1);
    expect(findProduct(' es-D001 ')?.name).toBe('Placa de desarrollo Nova');
  });
  it('rechaza SKU ausente, desconocido o contenido HTML', () => {
    for (const sku of [null, '', 'ES-INVALIDO', '<script>']) expect(findProduct(sku)).toBeUndefined();
    expect(filterProducts(products, '<script>')).toEqual([]);
  });
  it('combina texto, categoría y disponibilidad y devuelve cero resultados', () => {
    expect(filterProducts(products, 'ES-C', 'componentes', true)).toHaveLength(34);
    expect(filterProducts(products, 'ES-C0', 'energia', true)).toEqual([]);
    expect(filterProducts([], '', '', true)).toEqual([]);
  });
  it('mantiene centavos y escapa el SKU al construir enlaces', () => {
    expect(formatPrice(3599)).toContain('35.99');
    expect(productUrl('A&B')).toBe('/producto?sku=A%26B');
  });
});
