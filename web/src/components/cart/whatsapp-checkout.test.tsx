import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertPublicEnvironment } from '../../../scripts/public-env.mjs';
import { CART_KEY, encodeCart, reconcileCart } from '../../data/cart';
import { cart } from '../../data/cart-store';
import { products } from '../../data/catalog';
import { newFolio, parseWhatsappNumber, whatsappMessage, whatsappOrderUrl } from '../../data/whatsapp-order';
import CheckoutEntry from './GuestCheckout';
import WhatsappCheckout from './WhatsappCheckout';

const number = '526690000000';
const product = products.find(item => item.sku === 'ES-D002')!;
const loader = async () => [product];
function seed(quantity = 2) {
  localStorage.setItem(CART_KEY, encodeCart([{ sku: product.sku, quantity }]));
  cart.sync();
}
afterEach(() => { cleanup(); localStorage.clear(); cart.sync(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Pedido por WhatsApp', () => {
  it('valida el número y genera folios legibles', () => {
    expect(parseWhatsappNumber(number)).toBe(number);
    for (const invalid of ['6690000000', '+526690000000', '', undefined]) expect(parseWhatsappNumber(invalid)).toBeUndefined();
    expect(() => assertPublicEnvironment({ PUBLIC_ORDERS_WHATSAPP: number })).not.toThrow();
    expect(() => assertPublicEnvironment({ PUBLIC_ORDERS_WHATSAPP: '669 000 0000' })).toThrow();
    expect(newFolio()).toMatch(/^ES-[2-9A-HJKMNP-Z]{6}$/);
  });
  it('arma el mensaje con productos, subtotal y entrega sin permitir renglones ajenos', () => {
    const lines = reconcileCart([{ sku: product.sku, quantity: 2 }], [product]);
    const text = whatsappMessage(lines, 'shipping', { name: 'Ana\nFolio: X', zip: '82000', city: 'Mazatlán' }, 'ES-ABC234');
    expect(text).toContain('• 2 × Protoboard de laboratorio (ES-D002): $158.00');
    expect(text).toContain('*Subtotal: $158.00 MXN*');
    expect(text).toContain('Nombre: Ana Folio: X\n');
    expect(text).toContain('envío a C.P. 82000, Mazatlán');
    expect(whatsappMessage(lines, 'pickup', { name: 'Ana', zip: '82000', city: 'Mazatlán' }, 'ES-ABC234')).not.toContain('82000');
  });
  it('acorta el enlace de un carrito grande y conserva todos los SKU', () => {
    const many = Array.from({ length: 50 }, (_, index) => ({ ...product, sku: `ES-X${index + 100}`, name: 'ñ'.repeat(150) }));
    const url = whatsappOrderUrl(number, reconcileCart(many.map(({ sku }) => ({ sku, quantity: 1 })), many), 'pickup', { name: 'Ana', zip: '', city: '' }, 'ES-ABC234');
    expect(url.length).toBeLessThan(6000);
    for (const { sku } of many) expect(new URL(url).searchParams.get('text')).toContain(sku);
  });
  it('exige datos, abre el chat una vez y conserva el carrito hasta vaciarlo', async () => {
    seed();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const user = userEvent.setup();
    render(<WhatsappCheckout number={number} loader={loader} />);
    const send = await screen.findByRole('button', { name: 'Enviar pedido por WhatsApp' });
    await user.click(send);
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Código postal').getAttribute('aria-invalid')).toBe('true');
    await user.type(screen.getByLabelText('Tu nombre'), 'Ana');
    await user.type(screen.getByLabelText('Código postal'), '82000');
    await user.type(screen.getByLabelText('Ciudad y estado'), 'Mazatlán, Sinaloa');
    await user.click(send);
    expect(open).toHaveBeenCalledTimes(1);
    const url = new URL(String(open.mock.calls[0]![0]));
    expect(url.origin + url.pathname).toBe('https://wa.me/' + number);
    expect(url.searchParams.get('text')).toContain('82000, Mazatlán, Sinaloa');
    expect(screen.getByRole('link', { name: 'Abrir WhatsApp de nuevo' }).getAttribute('href')).toBe(url.href);
    expect(localStorage.getItem(CART_KEY)).toBe(encodeCart([{ sku: product.sku, quantity: 2 }]));
    await user.click(screen.getByRole('button', { name: 'Ya lo envié, vaciar carrito' }));
    expect(await screen.findByRole('heading', { name: 'Carrito vacío' })).toBeTruthy();
    expect(localStorage.getItem(CART_KEY)).toBeNull();
  });
  it.each([[true, 'Recibimos tu pedido'], [false, 'Termina tu pedido en WhatsApp']])('registra el pedido cuando está activo (aviso: %s)', async (notified, heading) => {
    seed();
    vi.spyOn(window, 'open').mockReturnValue(null);
    const request = vi.fn<typeof fetch>(async (_url, init) => Response.json(init?.method === 'POST' ? { registered: true, notified } : { enabled: true }));
    vi.stubGlobal('fetch', request);
    const user = userEvent.setup();
    render(<WhatsappCheckout number={number} loader={loader} />);
    await user.click(await screen.findByRole('radio', { name: /Recolección/ }));
    await user.type(screen.getByLabelText('Tu nombre'), 'Ana');
    await user.click(screen.getByRole('button', { name: 'Hacer pedido' }));
    expect(screen.getByLabelText('Teléfono o WhatsApp').getAttribute('aria-invalid')).toBe('true');
    await user.type(screen.getByLabelText('Teléfono o WhatsApp'), '669 000 0000');
    await user.click(screen.getByRole('button', { name: 'Hacer pedido' }));
    expect(await screen.findByRole('heading', { name: heading })).toBeTruthy();
    const posts = request.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(JSON.parse(String(posts[0]![1]!.body))).toMatchObject({ phone: '669 000 0000', method: 'pickup', items: [{ sku: product.sku, quantity: 2 }] });
    expect(localStorage.getItem(CART_KEY) === null).toBe(notified);
    expect(screen.queryByRole('button', { name: 'Modificar pedido' }) === null).toBe(notified);
  });
  it('bloquea el envío si faltan existencias', async () => {
    seed(product.stock_demo + 1);
    render(<WhatsappCheckout number={number} loader={loader} />);
    expect((await screen.findByRole('button', { name: 'Enviar pedido por WhatsApp' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('usa WhatsApp con número configurado y la simulación sin él', async () => {
    seed();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ enabled: false })));
    const { unmount } = render(<CheckoutEntry whatsapp={number} />);
    expect(await screen.findByRole('button', { name: 'Enviar pedido por WhatsApp' })).toBeTruthy();
    expect(screen.queryByText(/Simulación/)).toBeNull();
    unmount();
    render(<CheckoutEntry />);
    expect(await screen.findByText(/Simulación\. No se realizará/)).toBeTruthy();
  });
});
