import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { products } from '../data/catalog';
import ProductGallery from './ProductGallery';
import * as media from './ProductImage';

const product = products[0]!;
const front = { src: '/fixtures/front.webp', alt: 'Vista frontal', width: 800, height: 600 };
const side = { ...front, src: '/fixtures/side.webp', alt: 'Vista lateral' };
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('selecciona un ángulo por teclado y marca la miniatura activa', async () => {
  vi.spyOn(media, 'productImages').mockReturnValue([front, side]);
  render(<ProductGallery product={product} />);
  const figure = within(screen.getByRole('figure'));
  const first = screen.getByRole('button', { name: front.alt });
  const alternate = screen.getByRole('button', { name: side.alt });
  expect(figure.getByRole('img', { name: front.alt }).getAttribute('src')).toBe(front.src);
  expect(first.getAttribute('aria-pressed')).toBe('true');
  alternate.focus();
  await userEvent.keyboard('{Enter}');
  expect(figure.getByRole('img', { name: side.alt }).getAttribute('src')).toBe(side.src);
  expect(alternate.getAttribute('aria-pressed')).toBe('true');
  expect(first.getAttribute('aria-pressed')).toBe('false');
});

it('omite las miniaturas con una sola vista y rotula las ilustraciones sin fotos', () => {
  const images = vi.spyOn(media, 'productImages').mockReturnValue([front]);
  const { rerender } = render(<ProductGallery product={product} />);
  expect(screen.queryByRole('list', { name: 'Vistas del producto' })).toBeNull();
  images.mockReturnValue([]);
  rerender(<ProductGallery product={product} />);
  expect(screen.getByText(/Ilustración de referencia/)).toBeTruthy();
  expect(screen.queryByRole('img')).toBeNull();
});

it('sustituye una imagen rota e intenta cargar otra fuente válida', () => {
  const { container, rerender } = render(<media.default product={product} asset={front} />);
  fireEvent.error(screen.getByRole('img', { name: front.alt }));
  expect(screen.queryByRole('img')).toBeNull();
  expect(screen.getByText('Imagen no disponible: Vista frontal')).toBeTruthy();
  expect(container.querySelector('.product-art')).toBeTruthy();
  rerender(<media.default product={product} asset={side} />);
  expect(screen.getByRole('img', { name: side.alt }).getAttribute('src')).toBe(side.src);
  expect(screen.queryByText(/Imagen no disponible/)).toBeNull();
});
