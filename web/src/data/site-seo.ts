import { buildEnvironment, policyKeys, policyRoute, publicSite, type BusinessEnv } from './business';
import { loadProducts, type Product } from './catalog';
import { deliveryAsset } from './commercial';

const node = globalThis as typeof globalThis & { process?: { env?: BusinessEnv } };
export const site = publicSite(buildEnvironment(import.meta.env, node.process?.env));
export const catalogProductPath = (sku: string) => '/productos/' + encodeURIComponent(sku) + '/';
const publicPaths = ['/', '/acerca/', '/catalogo/', '/calculadoras/', ...policyKeys.map(policyRoute)];
export const normalizedPath = (path: string) => path.endsWith('/') ? path : path + '/';
export const siteUrl = (path: string) => site.origin ? new URL(normalizedPath(path), site.origin).href : undefined;
export const publicIndexPath = (path: string) => publicPaths.includes(normalizedPath(path)) || /^\/productos\/[A-Z0-9][A-Z0-9-]{0,49}\/$/.test(path);

export const verifiedCatalogProduct = (product: Product) => product.catalogStatus === 'verified' && product.price_cents > 0
  && /^electroshop\/production\//.test(product.media?.[0]?.public_id ?? '');
let eligible: Promise<readonly Product[]> | undefined;
export function indexableProducts() {
  if (!site.index) return Promise.resolve([] as readonly Product[]);
  return eligible ??= loadProducts().then(products => products.filter(verifiedCatalogProduct));
}

export function sitemapPaths(products: readonly Product[]) {
  return [...publicPaths.filter(path => path !== '/catalogo/' || products.length > 0), ...products.filter(verifiedCatalogProduct).map(product => catalogProductPath(product.sku))];
}

export function structuredProduct(product: Product) {
  const images = product.media?.filter(image => image.public_id.startsWith('electroshop/production/')).map(image => deliveryAsset(image).src);
  return { '@context': 'https://schema.org', '@type': 'Product', name: product.name, description: product.description,
    sku: product.sku, url: siteUrl(catalogProductPath(product.sku)), image: images,
    ...(product.brand ? { brand: { '@type': 'Brand', name: product.brand } } : {}),
    ...(product.manufacturerModel ? { model: product.manufacturerModel } : {}) };
}

export const jsonLd = (value: object) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
