import { useEffect, useState } from 'react';
import { categories, loadCachedProducts, type Product } from '../data/catalog';
import ProductCard from './ProductCard';

export default function FeaturedProducts() {
  const [items, setItems] = useState<readonly Product[]>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadCachedProducts().then(products => { if (active) setItems(products); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [attempt]);

  if (error) return <div className="empty" role="alert">
    <p>No pudimos consultar los productos destacados.</p>
    <button className="button secondary" onClick={() => { setError(false); setAttempt(value => value + 1); }}>Reintentar</button>
  </div>;
  if (!items) return <p className="empty" role="status">Consultando el catálogo…</p>;
  const featured = categories.flatMap(({ id }) => {
    const featuredProduct = items.find(product => product.category === id && product.stock_demo > 0)
      ?? items.find(product => product.category === id);
    return featuredProduct ? [featuredProduct] : [];
  });
  return featured.length ? <div className="product-grid home-products">{featured.map(product =>
    <ProductCard key={product.sku} product={product} />)}</div>
    : <p className="empty">Aún no hay productos en el catálogo.</p>;
}
