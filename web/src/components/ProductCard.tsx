import { categories, formatPrice, productUrl, stockLimit, type Product } from '../data/catalog';
import { useState } from 'react';
import ProductImage, { productImages } from './ProductImage';
import FavoriteButton from './FavoriteButton';
import { AddToCart } from './cart/CartControls';

export default function ProductCard({ product, purchasable = false }: { product: Product; purchasable?: boolean }) {
  const images = productImages(product);
  const [secondary, setSecondary] = useState(false);
  const commercial = product.commercialStock !== undefined;
  const reference = product.catalogStatus !== 'verified';
  const stock = stockLimit(product);
  return <article className="product-card">
    <a href={productUrl(product.sku)} className="product-link"
      onPointerEnter={event => { if (event.pointerType === 'mouse') setSecondary(true); }}
      onPointerLeave={() => setSecondary(false)} onFocus={() => setSecondary(true)} onBlur={() => setSecondary(false)}>
      <ProductImage product={product} asset={(secondary ? images[1] : undefined) ?? images[0]} sizes="(min-width: 1024px) 25vw, 50vw" />
      <div className="card-body">
        <p className="sku">{product.sku} <span>{categories.find(category => category.id === product.category)?.name}</span></p>
        <h3>{product.name}</h3>
        <div className="price-row"><strong>{formatPrice(product.price_cents)}</strong><span>MXN</span></div>
        <p className="card-description">{product.description}</p>
        <p className={`stock ${stock ? '' : 'unavailable'}`}>{commercial && reference ? 'Ficha de referencia' : stock ? stock <= 5 ? `${stock} disponibles`.replace(/^1 disponibles$/, '1 disponible') : 'Disponible' : 'Agotado'}{!commercial && !purchasable && ' · Referencia'}</p>
      </div>
    </a>
    <FavoriteButton sku={product.sku} name={product.name} />
    {purchasable && (!commercial || !reference) && <AddToCart product={product} compact />}
  </article>;
}
