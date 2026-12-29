import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import Catalog from './Catalog';
import ProductArt from './ProductArt';
import ProductDetail from './ProductDetail';
import { products, type Product } from '../data/catalog';

// Real-browser smoke covers these rules, which need CSS and a canvas.
const jsdomAxeRules = { 'color-contrast': { enabled: false }, 'label-content-name-mismatch': { enabled: false } };
afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); window.localStorage.clear(); window.dispatchEvent(new Event('pageshow')); });

// Réplica mínima del buscador que Layout.astro coloca en el encabezado.
const HeaderSearch = () => <form role="search"><label htmlFor="site-search">Buscar por nombre o SKU</label>
  <input id="site-search" type="search" name="q" /><button type="submit">Buscar</button></form>;

describe('Catálogo interactivo', () => {
  it('muestra los filtros aplicados y permite quitarlos uno por uno', async () => {
    const user = userEvent.setup();
    render(<><HeaderSearch /><Catalog /></>);
    await screen.findByText('420 de 420 productos');
    expect(screen.queryByRole('list', { name: 'Filtros aplicados' })).toBeNull();
    await user.type(screen.getByRole('searchbox'), 'kit');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'componentes');
    await user.click(screen.getByLabelText('Solo disponibles'));
    expect(screen.getByText('3 de 420 productos')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Quitar filtro: “kit”' }));
    expect(screen.getByText('198 de 420 productos')).toBe(document.activeElement);
    await waitFor(() => expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe(''));
    await user.click(screen.getByRole('button', { name: 'Quitar filtro: Componentes' }));
    await user.click(screen.getByRole('button', { name: 'Quitar filtro: Solo disponibles' }));
    expect(screen.getByText('420 de 420 productos')).toBeTruthy();
  });
  it('guarda filtros y orden en la URL y los recupera al volver', async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/catalogo?utm=qa');
    const first = render(<><HeaderSearch /><Catalog /></>);
    await screen.findByText('420 de 420 productos');
    await user.type(screen.getByRole('searchbox'), 'es-c');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'componentes');
    await user.click(screen.getByLabelText('Solo disponibles'));
    await user.selectOptions(screen.getByLabelText('Ordenar'), 'price-asc');
    await waitFor(() => expect(window.location.search).toBe('?utm=qa&q=es-c&categoria=componentes&disponibles=1&orden=price-asc'));
    first.unmount();
    render(<><HeaderSearch /><Catalog /></>);
    await screen.findByText('34 de 420 productos');
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('es-c');
    expect((screen.getByLabelText('Ordenar') as HTMLSelectElement).value).toBe('price-asc');
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => expect(window.location.search).toBe('?utm=qa'));
  });
  it('ignora valores desconocidos en la URL', async () => {
    window.history.replaceState({}, '', '/catalogo?categoria=otra&orden=toString&disponibles=no');
    render(<Catalog />);
    await screen.findByText('420 de 420 productos');
    await waitFor(() => expect(window.location.search).toBe(''));
  });
  it('indica agotado en el botón y da a cada producto su propia ilustración', async () => {
    const { container } = render(<Catalog />);
    await screen.findByText('420 de 420 productos');
    const soldOut = screen.getByRole('button', { name: 'Agotado: Capacitor cerámico · kit' });
    expect(soldOut.hasAttribute('disabled')).toBe(true);
    expect(soldOut.textContent).toBe('Agotado');
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar más productos' }));
    await waitFor(() => expect(window.location.search).toBe('?ver=48'));
    expect(container.querySelectorAll('.product-art svg')).toHaveLength(48);
    const drawings = products.map(product => { const art = render(<ProductArt sku={product.sku} category={product.category} />); const html = art.container.querySelector('svg')!.innerHTML; art.unmount(); return html; });
    expect(drawings).toHaveLength(420);
    expect(new Set(drawings).size).toBe(420);
  });
  it('combina tipo, precio y vista de lista, y los recupera desde la URL', async () => {
    const user = userEvent.setup();
    const first = render(<Catalog />);
    await screen.findByText('420 de 420 productos');
    await user.selectOptions(screen.getByLabelText('Tipo de producto'), 'sensores');
    expect((screen.getByLabelText('Categoría') as HTMLSelectElement).value).toBe('desarrollo');
    await user.type(screen.getByLabelText('Precio mínimo'), '50');
    await user.type(screen.getByLabelText('Precio máximo'), '6x5');
    await user.click(screen.getByRole('button', { name: 'Lista' }));
    expect(screen.getByText('7 de 420 productos')).toBeTruthy();
    await waitFor(() => expect(window.location.search).toBe('?categoria=desarrollo&tipo=sensores&min=50&max=65&vista=lista'));
    first.unmount();
    render(<Catalog />);
    await screen.findByText('7 de 420 productos');
    expect(screen.getByRole('button', { name: 'Lista' }).getAttribute('aria-pressed')).toBe('true');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'energia');
    expect((screen.getByLabelText('Tipo de producto') as HTMLSelectElement).value).toBe('');
  });
  it('guarda favoritos en el navegador y permite verlos', async () => {
    const user = userEvent.setup();
    render(<Catalog />);
    await screen.findByText('420 de 420 productos');
    await user.click(screen.getByLabelText('Mis favoritos'));
    expect(screen.getByText('Aún no tienes favoritos')).toBeTruthy();
    await user.click(screen.getByLabelText('Mis favoritos'));
    await user.click(screen.getByRole('button', { name: 'Favorito: Placa de desarrollo Nova' }));
    expect(window.localStorage.getItem('electroshop-favorites')).toBe('["ES-D001"]');
    await user.click(screen.getByLabelText('Mis favoritos'));
    expect(screen.getByText('1 de 420 productos')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Favorito: Placa de desarrollo Nova' }));
    expect(window.localStorage.getItem('electroshop-favorites')).toBeNull();
  });
  it('ordena en ambos sentidos por centavos y por nombre, y restablece el orden del origen', async () => {
    const source: readonly Product[] = Object.freeze([
      { sku: 'QA-1', name: 'Zócalo', category: 'componentes', description: 'Referencia', price_cents: 101, stock_demo: 1 },
      { sku: 'QA-2', name: 'Adaptador 10', category: 'energia', description: 'Referencia', price_cents: 100, stock_demo: 1 },
      { sku: 'QA-3', name: 'Adaptador 2', category: 'energia', description: 'Referencia', price_cents: 102, stock_demo: 1 },
    ]);
    const user = userEvent.setup();
    render(<Catalog loader={async () => source} />);
    await screen.findByText('3 de 3 productos');
    const names = () => screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent);
    const select = screen.getByLabelText('Ordenar');
    await user.selectOptions(select, 'price-asc');
    expect(names()).toEqual(['Adaptador 10', 'Zócalo', 'Adaptador 2']);
    await user.selectOptions(select, 'price-desc');
    expect(names()).toEqual(['Adaptador 2', 'Zócalo', 'Adaptador 10']);
    await user.selectOptions(select, 'name');
    expect(names()).toEqual(['Adaptador 2', 'Adaptador 10', 'Zócalo']);
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(names()).toEqual(['Zócalo', 'Adaptador 10', 'Adaptador 2']);
  });
  it('combina filtros, anuncia cero resultados y permite limpiar', async () => {
    const user = userEvent.setup();
    render(<><HeaderSearch /><Catalog /></>);
    await screen.findByText('420 de 420 productos');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'componentes');
    await user.click(screen.getByLabelText('Solo disponibles'));
    expect(screen.getByText('198 de 420 productos')).toBeTruthy();
    await user.type(screen.getByRole('searchbox'), 'inexistente');
    expect(screen.getByText('No encontramos coincidencias')).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0]!);
    expect(screen.getByText('420 de 420 productos')).toBeTruthy();
  });
  it('recibe búsqueda y categoría desde la navegación', async () => {
    window.history.replaceState({}, '', '/catalogo?q=es-d001&categoria=desarrollo');
    render(<Catalog />);
    await screen.findByText('1 de 420 productos');
    expect(screen.getByRole('heading', { name: 'Placa de desarrollo Nova' })).toBeTruthy();
  });
  it('presenta carga y catálogo vacío', async () => {
    render(<Catalog loader={async () => []} />);
    expect(screen.getByRole('status').textContent).toBe('Cargando catálogo…');
    await screen.findByText('Aún no hay productos');
  });
  it('presenta un error legible y reintenta', async () => {
    let calls = 0;
    const loader = async () => { calls++; if (calls === 1) throw new Error('demo'); return []; };
    render(<Catalog loader={loader} />);
    await screen.findByRole('alert');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reintentar' }));
    await screen.findByText('Aún no hay productos');
    expect(calls).toBe(2);
  });
  it('no presenta infracciones automatizables básicas de accesibilidad', async () => {
    const { container } = render(<main><h1>Catálogo</h1><Catalog /></main>);
    await screen.findByText('420 de 420 productos');
    const result = await axe.run(container, { rules: jsdomAxeRules });
    expect(result.violations).toEqual([]);
  });
});

describe('Ficha por SKU', () => {
  it('muestra precio, stock, cantidad y permite agregar al carrito', async () => {
    window.history.replaceState({}, '', '/producto?sku=es-d001');
    const { container } = render(<main><ProductDetail /></main>);
    await screen.findByRole('heading', { name: 'Placa de desarrollo Nova' });
    expect(screen.getByText('8 unidades disponibles')).toBeTruthy();
    expect(screen.getByLabelText(/Cantidad de Placa/).getAttribute('max')).toBe('8');
    expect(screen.getByRole('button', { name: /Agregar al carrito/ }).hasAttribute('disabled')).toBe(false);
    const result = await axe.run(container, { rules: jsdomAxeRules });
    expect(result.violations).toEqual([]);
  });
  it('maneja SKU inválido con enlace para volver', async () => {
    window.history.replaceState({}, '', '/producto?sku=desconocido');
    render(<ProductDetail />);
    await waitFor(() => expect(screen.getByRole('heading').textContent).toBe('Producto no encontrado'));
    expect(screen.getByRole('link', { name: 'Explorar catálogo' }).getAttribute('href')).toBe('/catalogo');
  });
  it('deshabilita cantidad si no hay stock', async () => {
    window.history.replaceState({}, '', '/producto?sku=ES-C003');
    render(<ProductDetail />);
    await screen.findByText('Agotado', { selector: '.stock' });
    expect(screen.getByLabelText(/^Cantidad de /).hasAttribute('disabled')).toBe(true);
  });
});
