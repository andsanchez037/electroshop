import { extraProducts, productType, type ProductTypeId } from './catalog-extra.ts';

export const categories = [
  { id: 'componentes', name: 'Componentes', mark: '01', description: 'Pequeñas piezas, grandes posibilidades.' },
  { id: 'desarrollo', name: 'Desarrollo', mark: '02', description: 'Del primer circuito al siguiente prototipo.' },
  { id: 'herramientas', name: 'Herramientas', mark: '03', description: 'Mide, conecta y construye con precisión.' },
  { id: 'energia', name: 'Energía', mark: '04', description: 'El punto de partida de tus proyectos.' },
] as const;

export type CategoryId = typeof categories[number]['id'];
export interface Product {
  readonly sku: string;
  readonly name: string;
  readonly category: CategoryId;
  readonly description: string;
  readonly price_cents: number;
  readonly stock_demo: number;
  readonly commercialStock?: number;
  readonly catalogStatus?: 'reference' | 'verified';
  readonly brand?: string;
  readonly manufacturerModel?: string;
  readonly specifications?: readonly import('./commercial').Specification[];
  readonly media?: readonly import('./commercial').CatalogMedia[];
}

export const products: readonly Product[] = [
  { sku: 'ES-C001', name: 'Kit de resistencias 220 Ω', category: 'componentes', description: 'Juego de 20 resistencias para armar divisores de voltaje.', price_cents: 3500, stock_demo: 24 },
  { sku: 'ES-C002', name: 'LED violeta · 10 piezas', category: 'componentes', description: 'Paquete de indicadores violetas de 5 mm para señales luminosas.', price_cents: 2800, stock_demo: 18 },
  { sku: 'ES-C003', name: 'Capacitor cerámico · kit', category: 'componentes', description: 'Selección de capacitores cerámicos para circuitos de filtrado y temporización.', price_cents: 4200, stock_demo: 0 },
  { sku: 'ES-C004', name: 'Pulsadores de práctica', category: 'componentes', description: 'Juego de diez pulsadores de montaje para entradas digitales.', price_cents: 3200, stock_demo: 12 },
  { sku: 'ES-D001', name: 'Placa de desarrollo Nova', category: 'desarrollo', description: 'Placa de referencia para prototipos con entradas y salidas digitales.', price_cents: 24900, stock_demo: 8 },
  { sku: 'ES-D002', name: 'Protoboard de laboratorio', category: 'desarrollo', description: 'Base de 400 puntos para organizar conexiones sin soldadura.', price_cents: 7900, stock_demo: 20 },
  { sku: 'ES-D003', name: 'Cables puente · 40 piezas', category: 'desarrollo', description: 'Juego de cables puente para distribuir conexiones en un prototipo.', price_cents: 5900, stock_demo: 15 },
  { sku: 'ES-D004', name: 'Sensor de luz Aurora', category: 'desarrollo', description: 'Módulo de referencia para proyectos de detección de luz.', price_cents: 8900, stock_demo: 0 },
  { sku: 'ES-H001', name: 'Multímetro de práctica', category: 'herramientas', description: 'Instrumento de referencia para mediciones básicas. Consulta la ficha del fabricante antes de usar un equipo real.', price_cents: 31900, stock_demo: 6 },
  { sku: 'ES-H002', name: 'Pinza de corte fino', category: 'herramientas', description: 'Pinza de corte fino para el banco de trabajo.', price_cents: 11900, stock_demo: 9 },
  { sku: 'ES-H003', name: 'Soporte de soldadura', category: 'herramientas', description: 'Soporte de banco para mantener el área de soldadura organizada.', price_cents: 15900, stock_demo: 4 },
  { sku: 'ES-H004', name: 'Destornilladores de precisión', category: 'herramientas', description: 'Estuche de seis puntas para trabajos de precisión en electrónica.', price_cents: 17900, stock_demo: 0 },
  { sku: 'ES-E001', name: 'Fuente de banco Mini', category: 'energia', description: 'Fuente de banco de referencia para prototipos.', price_cents: 64900, stock_demo: 3 },
  { sku: 'ES-E002', name: 'Portapilas de práctica', category: 'energia', description: 'Soporte para dos pilas AA en montajes de alimentación portátil.', price_cents: 2500, stock_demo: 30 },
  { sku: 'ES-E003', name: 'Módulo regulador Delta', category: 'energia', description: 'Módulo de referencia para proyectos de regulación de tensión.', price_cents: 6900, stock_demo: 11 },
  { sku: 'ES-E004', name: 'Cable de alimentación USB', category: 'energia', description: 'Cable USB de un metro para conexiones de alimentación de baja tensión.', price_cents: 4900, stock_demo: 16 },
  ...extraProducts,
];

export const normalize = (value: string) => value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es-MX');
export const findProduct = (sku: string | null) => products.find(product => normalize(product.sku) === normalize(sku ?? ''));
const fillerWords = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'para', 'con', 'y']);
function searchTerms(query: string) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const useful = words.filter(word => !fillerWords.has(word));
  return useful.length ? useful : words;
}
/** Cada palabra debe aparecer en el nombre, SKU, categoría o descripción, en cualquier orden. */
function matches(product: Product, terms: readonly string[]) {
  const category = categories.find(item => item.id === product.category)?.name ?? '';
  const text = normalize(`${product.name} ${product.sku} ${category} ${productType(product.sku)?.name ?? ''} ${product.description}`);
  return terms.every(term => text.includes(term));
}
export interface ProductFilters { type?: ProductTypeId | ''; minCents?: number; maxCents?: number; skus?: readonly string[] }
export function filterProducts(source: readonly Product[], query = '', category = '', available = false,
  { type, minCents = 0, maxCents = Infinity, skus }: ProductFilters = {}) {
  const terms = searchTerms(query);
  return source.filter(product => matches(product, terms)
    && (!category || product.category === category) && (!available || stockLimit(product) > 0)
    && (!type || productType(product.sku)?.id === type) && (!skus || skus.includes(product.sku))
    && product.price_cents >= minCents && product.price_cents <= maxCents);
}
export const stockLimit = (product: Product) => product.commercialStock ?? product.stock_demo;
export const formatPrice = (cents: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(cents / 100);
export const productUrl = (sku: string) => `/producto?sku=${encodeURIComponent(sku)}`;

// Mantiene la interfaz pública aprobada; la selección del origen se resuelve al usarla.
export async function loadProducts(): Promise<readonly Product[]> {
  const { loadCatalogProducts } = await import('./catalog-source');
  return loadCatalogProducts();
}
/** Para navegar: admite datos de hasta cinco minutos. Carrito y checkout usan loadProducts. */
export async function loadCachedProducts(): Promise<readonly Product[]> {
  const { loadCatalogProducts } = await import('./catalog-source');
  return loadCatalogProducts({ cached: true });
}
