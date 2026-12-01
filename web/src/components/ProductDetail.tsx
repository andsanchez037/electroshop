import { useEffect, useState } from 'react';
import { categories, findProduct, loadProducts, normalize, formatPrice, type Product } from '../data/catalog';
import ProductGallery from './ProductGallery';
import ProductCard from './ProductCard';
import { AddToCart } from './cart/CartControls';

const catalogCopy: Readonly<Partial<Record<string, string>>> = {
  'ES-C001': 'Juego de 20 resistencias para armar divisores de voltaje.',
  'ES-C002': 'Paquete de indicadores violetas de 5 mm para señales luminosas.',
  'ES-C003': 'Selección de capacitores cerámicos para circuitos de filtrado y temporización.',
  'ES-C004': 'Juego de diez pulsadores de montaje para entradas digitales.',
  'ES-D001': 'Placa de referencia para prototipos con entradas y salidas digitales.',
  'ES-D002': 'Base de 400 puntos para organizar conexiones sin soldadura.',
  'ES-D003': 'Juego de cables puente para distribuir conexiones en un prototipo.',
  'ES-D004': 'Módulo de referencia para proyectos de detección de luz.',
  'ES-H001': 'Instrumento de referencia para mediciones básicas. Consulta la ficha del fabricante antes de usar un equipo real.',
  'ES-H002': 'Pinza de corte fino para el banco de trabajo.',
  'ES-H003': 'Soporte de banco para mantener el área de soldadura organizada.',
  'ES-H004': 'Estuche de seis puntas para trabajos de precisión en electrónica.',
  'ES-E001': 'Fuente de banco de referencia para prototipos.',
  'ES-E002': 'Soporte para dos pilas AA en montajes de alimentación portátil.',
  'ES-E003': 'Módulo de referencia para proyectos de regulación de tensión.',
  'ES-E004': 'Cable USB de un metro para conexiones de alimentación de baja tensión.',
};

export default function ProductDetail({ loader = loadProducts }: { loader?: () => Promise<readonly Product[]> }) {
  const [items, setItems] = useState<readonly Product[]>();
  const [product, setProduct] = useState<Product>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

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
  const related = items.filter(item => item.category === product.category && item.sku !== product.sku).slice(0, 4);
  const editorialCopy = product.description === findProduct(product.sku)?.description ? catalogCopy[product.sku] : undefined;

  return <>
    <nav className="breadcrumb" aria-label="Ruta del producto">
      <a href="/">Inicio</a><a href="/catalogo">Catálogo</a>
      <a href={`/catalogo?categoria=${product.category}`}>{category?.name}</a><span aria-current="page">{product.sku}</span>
    </nav>
    <article className="detail-grid">
      <ProductGallery key={product.sku} product={product} />
      <div className="detail-copy">
        <p className="eyebrow">{category?.name}</p>
        <h1>{product.name}</h1>
        <p className="sku">SKU {product.sku}</p>
        <p className="detail-price">{formatPrice(product.price_cents)} <span>MXN</span></p>
        <p className={`stock ${product.stock_demo ? '' : 'unavailable'}`}>{product.stock_demo ? `${product.stock_demo} unidades disponibles` : 'Agotado'}</p>
        <p className="shop-fine-print">Precio y existencias de referencia.</p>
        <div className="detail-purchase"><AddToCart key={product.sku} product={product} /></div>
        <section className="detail-description" aria-labelledby="product-description-title">
          <h2 id="product-description-title">Descripción</h2><p>{editorialCopy ?? product.description}</p>
        </section>
      </div>
    </article>
    {related.length > 0 && <section className="home-section related-products">
      <div className="section-heading"><h2>Productos relacionados</h2><a href={`/catalogo?categoria=${product.category}`}>Ver categoría</a></div>
      <div className="product-grid home-products">{related.map(item => <ProductCard key={item.sku} product={item} />)}</div>
    </section>}
  </>;
}
