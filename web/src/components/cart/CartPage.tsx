import { useRef, useState } from 'react';
import { cartSignature, reconcileCart } from '../../data/cart';
import { cartCsv, cartText, listNotice } from '../../data/cart-list';
import { cart, useCart } from '../../data/cart-store';
import { ordersWhatsapp } from '../../data/whatsapp-order';
import { CatalogStatus, EmptyCart, OrderSummary, ShoppingLines, useShoppingCatalog } from './CartContent';

export default function CartPage() {
  const { lines, ready, memoryOnly, repaired } = useCart();
  const catalog = useShoppingCatalog();
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const cancel = useRef<HTMLButtonElement>(null);
  const clearButton = useRef<HTMLButtonElement>(null);
  const pending = useRef(false);
  async function change(work: () => Promise<string | undefined>, success: string, restoreFocus = false, sku?: string) {
    if (pending.current) return;
    pending.current = true;
    setMessage('');
    setError('');
    try {
      const failure = await work();
      if (failure) setError(failure);
      else setMessage(success);
      if (restoreFocus || sku) {
        requestAnimationFrame(() => {
          const next = sku ? document.getElementById(`cart-remove-${sku}`) : null;
          (next ?? document.getElementById('cart-page-title'))?.focus();
        });
      }
    } finally { pending.current = false; }
  }
  async function copyList() {
    setMessage(''); setError('');
    try { await navigator.clipboard.writeText(cartText(reviewed)); setMessage('Lista copiada.'); }
    catch { setError('El navegador no permitió copiar. Descarga la lista en su lugar.'); }
  }
  function downloadList() {
    const url = URL.createObjectURL(new Blob([cartCsv(reviewed)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'lista-electro-shop.csv'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setError(''); setMessage('Lista descargada.');
  }
  const reviewed = reconcileCart(lines, catalog.products);
  const blocked = reviewed.some(line => line.issue);
  return <>
    <p className="shop-fine-print">{catalog.products.some(product => product.commercialStock !== undefined) ? 'Importes sujetos a confirmación al finalizar el pedido.' : 'Precios y existencias de referencia.'}</p>
    {memoryOnly && <p className="notice">El navegador bloquea el guardado. Tu carrito podría perderse al salir de esta página.</p>}
    {repaired && <p className="notice">Omitimos selecciones guardadas que no se pudieron recuperar.</p>}
    <p className="shop-announcement" role="status">{message}</p>
    {error && <p role="alert" className="notice">{error}</p>}
    {!ready ? <p className="empty" role="status">Cargando carrito…</p>
      : !lines.length ? <EmptyCart />
      : <>
        <div className="shop-toolbar">
          <a href="/catalogo" className="text-button">Seguir explorando</a>
          {catalog.status === 'ready' && <a href="#resumen-pedido" className="text-button">Ver resumen</a>}
          <button className="text-button" type="button" ref={clearButton} onClick={() => {
            setConfirmation(cartSignature(lines));
            requestAnimationFrame(() => cancel.current?.focus());
          }}>Vaciar carrito</button>
        </div>
        {confirmation !== null && <section className="shop-panel cart-confirm" aria-labelledby="clear-cart-title">
          <h2 id="clear-cart-title">¿Vaciar tu carrito?</h2><p>Se quitarán todos los productos seleccionados.</p>
          <div className="shop-actions">
            <button type="button" ref={cancel} className="button secondary" onClick={() => { setConfirmation(null); clearButton.current?.focus(); }}>Conservar carrito</button>
            <button type="button" className="button" onClick={() => {
              setConfirmation(null);
              void change(() => cart.clear(confirmation), 'Vaciaste el carrito.', true);
            }}>Sí, vaciar carrito</button>
          </div>
        </section>}
        {catalog.status !== 'ready' ? <CatalogStatus status={catalog.status} retry={catalog.retry} />
          : <div className="shop-layout">
            <section aria-labelledby="cart-lines-title">
              <h2 className="sr-only" id="cart-lines-title">Productos en tu carrito</h2>
              <ShoppingLines lines={reviewed}
              onQuantity={(line, quantity) => { if (line.product) {
                const product = line.product;
                void change(() => cart.set(product, quantity, line.quantity), 'Cantidad actualizada.', line.issue === 'stock');
              } }}
              onRemove={sku => {
                const index = lines.findIndex(line => line.sku === sku);
                const line = lines[index];
                if (!line) return;
                void change(() => cart.remove(sku, line.quantity), 'Producto eliminado.', true, lines[index + 1]?.sku ?? lines[index - 1]?.sku);
              }} />
            </section>
            <OrderSummary lines={reviewed}>
              {blocked ? <p className="shop-warning">Resuelve los cambios de disponibilidad para continuar.</p>
                : <a href="/checkout" className="button shop-primary">Continuar con el pedido</a>}
              <p className="shop-fine-print">{ordersWhatsapp ? 'El pedido se envía por WhatsApp. Ahí se acuerdan el envío y el pago.' : 'El costo de entrega se muestra al elegir un método.'}</p>
              {!blocked && <div className="cart-list-tools">
                <button type="button" className="text-button" onClick={() => void copyList()}>Copiar lista</button>
                <button type="button" className="text-button" onClick={downloadList}>Descargar para Excel</button>
                <p className="shop-fine-print">{listNotice}</p>
              </div>}
            </OrderSummary>
          </div>}
      </>}
  </>;
}
