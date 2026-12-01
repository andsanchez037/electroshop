import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import Catalog from './Catalog';
import ProductDetail from './ProductDetail';
import type { Product } from '../data/catalog';

// Real-browser smoke covers these rules, which need CSS and a canvas.
const jsdomAxeRules = { 'color-contrast': { enabled: false }, 'label-content-name-mismatch': { enabled: false } };
afterEach(() => { cleanup(); window.history.replaceState({}, '', '/'); });

describe('Catálogo interactivo', () => {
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
    render(<Catalog />);
    await screen.findByText('16 de 16 productos');
    await user.selectOptions(screen.getByLabelText('Categoría'), 'componentes');
    await user.click(screen.getByLabelText('Solo disponibles'));
    expect(screen.getByText('3 de 16 productos')).toBeTruthy();
    await user.type(screen.getByLabelText('Nombre o SKU'), 'inexistente');
    expect(screen.getByText('No encontramos coincidencias')).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0]!);
    expect(screen.getByText('16 de 16 productos')).toBeTruthy();
  });
  it('recibe búsqueda y categoría desde la navegación', async () => {
    window.history.replaceState({}, '', '/catalogo?q=es-d001&categoria=desarrollo');
    render(<Catalog />);
    await screen.findByText('1 de 16 productos');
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
    await screen.findByText('16 de 16 productos');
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
