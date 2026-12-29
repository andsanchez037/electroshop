import { useEffect, useRef, useState } from 'react';
import { categories, filterProducts, type Product } from '../data/catalog';
import { productTypes, type ProductTypeId } from '../data/catalog-extra.ts';
import { useFavorites } from '../data/favorites';
import { loadBrowseProducts } from '../data/checkout-client';
import ProductCard from './ProductCard';

const pageSize = 24;
const nameOrder = new Intl.Collator('es-MX', { numeric: true });
const comparators = {
  '': undefined,
  'price-asc': (a: Product, b: Product) => a.price_cents - b.price_cents,
  'price-desc': (a: Product, b: Product) => b.price_cents - a.price_cents,
  name: (a: Product, b: Product) => nameOrder.compare(a.name, b.name),
};
type SortOrder = keyof typeof comparators;
const pesos = (value: string | null) => value && /^\d{1,7}$/.test(value) ? String(Number(value)) : '';

export default function Catalog({ loader = loadBrowseProducts }: { loader?: () => Promise<readonly Product[]> }) {
  const [items, setItems] = useState<readonly Product[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [type, setType] = useState<ProductTypeId | ''>('');
  const [available, setAvailable] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [list, setList] = useState(false);
  const favorites = useFavorites();
  const [sort, setSort] = useState<SortOrder>('');
  const [limit, setLimit] = useState(pageSize);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [restored, setRestored] = useState(false);
  const filters = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Conserva lo que la persona haya escrito antes de activarse el catálogo.
    setQuery(document.querySelector<HTMLInputElement>('#site-search')?.value || (params.get('q') ?? ''));
    const initial = params.get('categoria') ?? '';
    const wanted = productTypes.find(item => item.id === params.get('tipo'));
    const known = categories.some(c => c.id === initial) ? initial : '';
    setCategory(known || (wanted?.category ?? ''));
    setType(wanted && (!known || wanted.category === known) ? wanted.id : '');
    setMin(pesos(params.get('min')));
    setMax(pesos(params.get('max')));
    setOnlyFavorites(params.get('favoritos') === '1');
    setList(params.get('vista') === 'lista');
    const shown = Number(params.get('ver'));
    if (Number.isInteger(shown) && shown > pageSize && shown <= 2400) setLimit(Math.ceil(shown / pageSize) * pageSize);
    setAvailable(params.get('disponibles') === '1');
    const order = params.get('orden') ?? '';
    setSort(Object.hasOwn(comparators, order) ? order as SortOrder : '');
    setRestored(true);
    // Los filtros llegan cerrados del servidor para no desplazar los productos en móvil.
    const desktop = window.matchMedia?.('(min-width: 800px)');
    const layoutFilters = () => { if (filters.current) filters.current.open = desktop?.matches ?? true; };
    layoutFilters();
    desktop?.addEventListener('change', layoutFilters);
    return () => desktop?.removeEventListener('change', layoutFilters);
  }, []);
  // El buscador del encabezado filtra en vivo; sin JavaScript conserva su envío normal.
  useEffect(() => {
    const field = document.querySelector<HTMLInputElement>('#site-search');
    if (!field) return;
    const search = () => { setQuery(field.value); setLimit(pageSize); };
    const submit = (event: Event) => { event.preventDefault(); search(); field.blur(); };
    field.addEventListener('input', search);
    field.form?.addEventListener('submit', submit);
    return () => { field.removeEventListener('input', search); field.form?.removeEventListener('submit', submit); };
  }, []);
  useEffect(() => {
    if (!restored) return;
    const field = document.querySelector<HTMLInputElement>('#site-search');
    if (field && field.value !== query) field.value = query;
    // Agrupa la escritura: los navegadores limitan los cambios de historial por segundo.
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      const values = { q: query.trim(), categoria: category, tipo: type, min, max, disponibles: available ? '1' : '',
        favoritos: onlyFavorites ? '1' : '', orden: sort, vista: list ? 'lista' : '', ver: limit > pageSize ? String(limit) : '' };
      for (const [key, value] of Object.entries(values)) {
        if (value) url.searchParams.set(key, value); else url.searchParams.delete(key);
      }
      if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
    }, 150);
    return () => clearTimeout(timer);
  }, [restored, query, category, type, min, max, available, onlyFavorites, sort, list, limit]);
  useEffect(() => {
    let active = true;
    setStatus('loading');
    loader().then(data => { if (active) { setItems(data); setStatus('ready'); } })
      .catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [loader, attempt]);

  const filtered = filterProducts(items, query, category, available, {
    type, minCents: min ? Number(min) * 100 : undefined, maxCents: max ? Number(max) * 100 : undefined, skus: onlyFavorites ? favorites : undefined });
  const compare = comparators[sort];
  if (compare) filtered.sort(compare);
  function clear() { setQuery(''); setCategory(''); setType(''); setMin(''); setMax(''); setOnlyFavorites(false); setAvailable(false); setSort(''); setLimit(pageSize); }

  const active = [
    ...(query.trim() ? [{ label: `“${query.trim()}”`, remove: () => setQuery('') }] : []),
    ...(category ? [{ label: categories.find(item => item.id === category)?.name ?? category, remove: () => { setCategory(''); setType(''); } }] : []),
    ...(type ? [{ label: productTypes.find(item => item.id === type)?.name ?? type, remove: () => setType('') }] : []),
    ...(min ? [{ label: `Desde $${min}`, remove: () => setMin('') }] : []),
    ...(max ? [{ label: `Hasta $${max}`, remove: () => setMax('') }] : []),
    ...(available ? [{ label: 'Solo disponibles', remove: () => setAvailable(false) }] : []),
    ...(onlyFavorites ? [{ label: 'Mis favoritos', remove: () => setOnlyFavorites(false) }] : []),
  ];

  return <div className="catalog-layout">
    <aside aria-label="Filtros de catálogo">
      <details className="filters" ref={filters}>
        <summary>Filtros</summary>
        <div className="filter-fields">
          <label htmlFor="category">Categoría</label>
          <select id="category" value={category} onChange={event => { setCategory(event.target.value); setType(''); setLimit(pageSize); }}>
            <option value="">Todas las categorías</option>
            {categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <label htmlFor="product-type">Tipo de producto</label>
          <select id="product-type" value={type} onChange={event => {
            const next = productTypes.find(item => item.id === event.target.value);
            setType(next?.id ?? ''); if (next) setCategory(next.category); setLimit(pageSize);
          }}>
            <option value="">Todos los tipos</option>
            {categories.filter(item => !category || item.id === category).map(item => <optgroup key={item.id} label={item.name}>
              {productTypes.filter(option => option.category === item.id).map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</optgroup>)}
          </select>
          <fieldset className="price-filter"><legend>Precio en pesos</legend>
            <label className="sr-only" htmlFor="price-min">Precio mínimo</label>
            <input id="price-min" inputMode="numeric" maxLength={7} placeholder="Mínimo" value={min} onChange={event => { setMin(event.target.value.replace(/\D/g, '')); setLimit(pageSize); }} />
            <label className="sr-only" htmlFor="price-max">Precio máximo</label>
            <input id="price-max" inputMode="numeric" maxLength={7} placeholder="Máximo" value={max} onChange={event => { setMax(event.target.value.replace(/\D/g, '')); setLimit(pageSize); }} />
          </fieldset>
          <label className="checkbox"><input type="checkbox" checked={available}
            onChange={event => { setAvailable(event.target.checked); setLimit(pageSize); }} /> Solo disponibles</label>
          <label className="checkbox"><input type="checkbox" checked={onlyFavorites}
            onChange={event => { setOnlyFavorites(event.target.checked); setLimit(pageSize); }} /> Mis favoritos</label>
          <button type="button" className="text-button" onClick={clear}>Limpiar filtros</button>
        </div>
      </details>
    </aside>
    <p className="results-count" role="status" ref={summary} tabIndex={-1}>{status === 'loading' ? 'Cargando catálogo…' : status === 'error' ? 'Catálogo no disponible' : `${filtered.length} de ${items.length} productos`}</p>
    <div className="sort-control"><label htmlFor="catalog-sort">Ordenar</label>
      <select id="catalog-sort" value={sort} onChange={event => { setSort(event.target.value as SortOrder); setLimit(pageSize); }}>
        <option value="">Orden del catálogo</option>
        <option value="price-asc">Menor precio</option>
        <option value="price-desc">Mayor precio</option>
        <option value="name">Nombre (A–Z)</option>
      </select>
      <button type="button" className="view-toggle" aria-pressed={list} onClick={() => setList(!list)}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 5h2m3 0h9M3 10h2m3 0h9M3 15h2m3 0h9" /></svg>
        Lista</button>
    </div>
    <section aria-label="Productos" aria-busy={status === 'loading'}>
      <h2 className="sr-only">Productos del catálogo</h2>
      {active.length > 0 && <ul className="active-filters" aria-label="Filtros aplicados">{active.map(item => <li key={item.label}>
        <button type="button" aria-label={`Quitar filtro: ${item.label}`}
          onClick={() => { item.remove(); setLimit(pageSize); summary.current?.focus(); }}><span>{item.label}</span> <span aria-hidden="true">×</span></button></li>)}</ul>}
      {status === 'loading' && <div className="product-grid" aria-hidden="true">{Array.from({ length: 6 }, (_, index) =>
        <div className="product-card product-placeholder" key={index}><div className="product-image" /><div className="card-body" /></div>)}</div>}
      {status === 'error' ? <div className="empty" role="alert"><h2>No pudimos cargar los productos</h2>
        <p>Intenta cargar el catálogo otra vez.</p><button className="button" onClick={() => setAttempt(attempt + 1)}>Reintentar</button></div>
        : status === 'ready' && filtered.length === 0 ? <div className="empty"><h2>{items.length && onlyFavorites && !favorites.length ? 'Aún no tienes favoritos' : items.length ? 'No encontramos coincidencias' : 'Aún no hay productos'}</h2>
          {items.length > 0 && <><p>{onlyFavorites && !favorites.length ? 'Usa el corazón de un producto para guardarlo en este navegador.' : 'Prueba con menos palabras, otro SKU u otra categoría.'}</p><button className="button secondary" onClick={clear}>Limpiar filtros</button></>}</div>
        : status === 'ready' && <>
          <div className={list ? 'product-grid product-list' : 'product-grid'}>{filtered.slice(0, limit).map(product => <ProductCard key={product.sku} product={product} purchasable />)}</div>
          {filtered.length > limit && <div className="catalog-more"><button type="button" className="button secondary"
            onClick={() => setLimit(value => value + pageSize)}>Mostrar más productos</button></div>}
        </>}
    </section>
  </div>;
}
