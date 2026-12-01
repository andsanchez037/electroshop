import { categories, formatPrice, productUrl, type Product } from '../data/catalog';
import ProductImage, { productImages } from './ProductImage';
import { AddToCart } from './cart/CartControls';

export default function ProductCard({ product, purchasable = false }: { product: Product; purchasable?: boolean }) {
  return <article className="product-card">
    <a href={productUrl(product.sku)} className="product-link">
      <ProductImage product={product} asset={productImages(product.sku)[0]} sizes="(min-width: 1024px) 25vw, 50vw" />
      <div className="card-body">
        <p className="sku">{product.sku} <span>· {categories.find(category => category.id === product.category)?.name}</span></p>
        <h3>{product.name}</h3>
        <div className="price-row"><strong>{formatPrice(product.price_cents)}</strong><span>MXN</span></div>
        <p className={`stock ${product.stock_demo ? '' : 'unavailable'}`}>{product.stock_demo ? 'Disponible' : 'Agotado'}</p>
      </div>
    </a>
    {purchasable && <AddToCart product={product} compact />}
  </article>;
}
