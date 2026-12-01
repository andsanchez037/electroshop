import { useState } from 'react';
import type { Product } from '../data/catalog';
import ProductArt from './ProductArt';

export interface ProductImageAsset {
  src: string;
  alt: string;
  width: number;
  height: number;
  srcSet?: string;
}

const mediaBySku: Readonly<Partial<Record<string, readonly ProductImageAsset[]>>> = {};
export const productImages = (sku: string) => mediaBySku[sku] ?? [];

export default function ProductImage({ product, asset, sizes, eager = false }: {
  product: Product;
  asset?: ProductImageAsset;
  sizes?: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState<string>();
  return <div className="product-image">
    {asset && failed !== asset.src
      ? <img src={asset.src} srcSet={asset.srcSet} sizes={sizes} width={asset.width} height={asset.height}
          alt={asset.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(asset.src)} />
      : <><ProductArt category={product.category} />{asset?.alt && <span className="sr-only">Imagen no disponible: {asset.alt}</span>}</>}
  </div>;
}
