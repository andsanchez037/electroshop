import { useEffect, useState } from 'react';
import { categories, normalize, formatPrice, stockLimit, type Product } from '../data/catalog';
import { loadBrowseProducts } from '../data/checkout-client';
import ProductGallery from './ProductGallery';
import ProductCard from './ProductCard';
import { useRecent } from '../data/recent';
import FavoriteButton from './FavoriteButton';
import { productType } from '../data/catalog-extra.ts';
import { AddToCart } from './cart/CartControls';

export default function ProductDetail({ loader = loadBrowseProducts }: { loader?: () => Promise<readonly Product[]> }) {
  const [items, setItems] = useState<readonly Product[]>();
  const [product, setProduct] = useState<Product>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const { recent, clear } = useRecent(product?.sku);

  useEffect(() => {
    let active = true;
    const sku = new URLSearchParams(window.location.search).get('sku');
    if (!sku?.trim()) { setItems([]); return; }
    loader().then(data => {
      if (!active) return;
      const found = data.find(item => normalize(item.sku) === normalize(sku));
      setItems(data);
      setProduct(found);
      document.title = found ? `${found.name} | Electro Shop` : 'Producto no encontrado | Electro Shop';
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [loader, attempt]);

  if (error) return <section className="empty" role="alert"><h1>No pudimos cargar el producto</h1>
    <p>Intenta consultar el catálogo otra vez.</p><button className="button" onClick={() => { setError(false); setItems(undefined); setAttempt(attempt + 1); }}>Reintentar</button>
  </section>;
  if (!items) return <p role="status" className="empty">Cargando ficha del producto…</p>;
  if (!product) return <section className="empty"><h1>Producto no encontrado</h1><p>El SKU no existe en el catálogo.</p><a className="button" href="/catalogo">Explorar catálogo</a></section>;

  const category = categories.find(item => item.id === product.category);
  const type = productType(product.sku);
  const siblings = items.filter(item => item.category === product.category && item.sku !== product.sku);
  const related = [...siblings.filter(item => type && productType(item.sku)?.id === type.id),
    ...siblings.filter(item => !type || productType(item.sku)?.id !== type.id)].slice(0, 4);

  const seen = recent.flatMap(sku => items.filter(item => item.sku === sku && !related.includes(item))).slice(0, 4);

  const commercial = product.commercialStock !== undefined;
  const reference = product.catalogStatus !== 'verified';
  const stock = stockLimit(product);

  return <>
    <nav className="breadcrumb" aria-label="Ruta del producto">
      <a href="/">Inicio</a><a href="/catalogo">Catálogo</a>
      <a href={`/catalogo?categoria=${product.category}`}>{category?.name}</a>
      {type && <a href={`/catalogo?categoria=${product.category}&tipo=${type.id}`}>{type.name}</a>}<span aria-current="page">{product.sku}</span>
    </nav>
    <article className="detail-grid">
      <ProductGallery key={product.sku} product={product} />
      <div className="detail-copy">
        <p className="eyebrow">{category?.name}</p>
        <h1>{product.name}</h1>
        <p className="sku">SKU {product.sku}</p>
        <p className="shop-fine-print">{product.catalogStatus === 'verified' ? 'Ficha comercial verificada' : 'Ficha de referencia'}</p>
        {(product.brand || product.manufacturerModel) && <dl className="product-specs">
          {product.brand && <div><dt>Marca</dt><dd>{product.brand}</dd></div>}
          {product.manufacturerModel && <div><dt>Modelo del fabricante</dt><dd>{product.manufacturerModel}</dd></div>}
        </dl>}
        <p className="detail-price">{formatPrice(product.price_cents)} <span>MXN</span></p>
        <p className={`stock ${stock ? '' : 'unavailable'}`}>
          {commercial && reference ? 'Ficha de referencia' : stock ? `${stock} unidades disponibles` : 'Agotado'}
        </p>
        {(!commercial || reference) && <p className="shop-fine-print">Precio y existencias de referencia.</p>}
        {(!commercial || !reference) && <div className="detail-purchase"><AddToCart key={product.sku} product={product} /></div>}
        <FavoriteButton sku={product.sku} name={product.name} labelled />
        <section className="detail-description" aria-labelledby="product-description-title">
          <h2 id="product-description-title">Descripción</h2><p>{product.description}</p>
        </section>
        {Boolean(product.specifications?.length) && <section className="detail-description" aria-labelledby="specifications-title">
          <h2 id="specifications-title">Especificaciones técnicas</h2>
          <dl className="product-specs">{product.specifications?.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
        </section>}
      </div>
    </article>
    {related.length > 0 && <section className="home-section related-products">
      <div className="section-heading"><h2>Productos relacionados</h2><a href={`/catalogo?categoria=${product.category}`}>Ver categoría</a></div>
      <div className="product-grid home-products">{related.map(item => <ProductCard key={item.sku} product={item} />)}</div>
    </section>}
    {seen.length > 0 && <section className="home-section">
      <div className="section-heading"><h2>Vistos recientemente</h2><button type="button" className="text-button" onClick={clear}>Borrar historial</button></div>
      <div className="product-grid home-products">{seen.map(item => <ProductCard key={item.sku} product={item} />)}</div>
    </section>}
  </>;
}
