import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import { formatCents, itemCount, reconcileCart, subtotal } from '../../data/cart';
import { cart, useCart } from '../../data/cart-store';
import { CatalogStatus, EmptyCart, ShoppingLines, useShoppingCatalog } from './CartContent';
import { CartIcon, cartAddedEvent } from './CartControls';

function DrawerContents({ close, closeButton }: { close: () => void; closeButton: HTMLButtonElement | null }) {
  const { lines, ready, memoryOnly } = useCart();
  const catalog = useShoppingCatalog();
  const prefix = useId();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const pending = useRef(false);
  const reviewed = reconcileCart(lines, catalog.products);
  const blocked = reviewed.some(line => line.issue);

  async function change(work: () => Promise<string | undefined>, success: string, focusSku?: string, restore = false) {
    if (pending.current) return;
    pending.current = true;
    setMessage('');
    setError('');
    try {
      const failure = await work();
      if (failure) setError(failure);
      else setMessage(success);
      if (restore) requestAnimationFrame(() => {
        const next = focusSku ? document.getElementById(`${prefix}-${focusSku}`) : null;
        (next ?? closeButton)?.focus();
      });
    } finally {
      pending.current = false;
    }
  }

  return <>
    <div className="drawer-body">
      <p className="shop-fine-print">{catalog.products.some(product => product.commercialStock !== undefined) ? 'Importes sujetos a confirmación al finalizar el pedido.' : 'Precios y existencias de referencia.'}</p>
      {memoryOnly && <p className="notice">El navegador bloquea el guardado del carrito.</p>}
      <p className="shop-announcement" role="status">{message}</p>
      {error && <p role="alert" className="notice">{error}</p>}
      {!ready ? <p role="status">Cargando carrito…</p>
        : lines.length === 0 ? <EmptyCart />
        : catalog.status !== 'ready' ? <CatalogStatus status={catalog.status} retry={catalog.retry} />
        : <ShoppingLines lines={reviewed} removeIdPrefix={prefix}
          onQuantity={(line, quantity) => {
            const product = line.product;
            if (product) void change(() => cart.set(product, quantity, line.quantity), 'Cantidad actualizada.', line.sku, line.issue === 'stock');
          }}
          onRemove={sku => {
            const index = lines.findIndex(line => line.sku === sku);
            const line = lines[index];
            if (line) void change(() => cart.remove(sku, line.quantity), 'Producto eliminado.', lines[index + 1]?.sku ?? lines[index - 1]?.sku, true);
          }} />}
    </div>
    <div className="drawer-footer">
      {ready && lines.length > 0 && catalog.status === 'ready' && <>
        <p className="drawer-total"><strong>Subtotal</strong><strong>{blocked ? 'Por revisar' : `${formatCents(subtotal(reviewed))} MXN`}</strong></p>
        {blocked ? <p className="shop-warning">Ajusta la selección para continuar.</p>
          : <a href="/checkout" className="button">Continuar con el pedido</a>}
      </>}
      <a href="/carrito" className="button secondary" onClick={close}>Ver carrito</a>
      <button type="button" className="text-button" onClick={close}>Seguir explorando</button>
    </div>
  </>;
}

export default function CartDrawer({ current }: { current: boolean }) {
  const { lines } = useCart();
  const count = itemCount(lines);
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);

  function show(trigger: HTMLElement | null) {
    const panel = dialog.current;
    if (!panel?.showModal || panel.open) return;
    origin.current = trigger;
    panel.showModal();
    closeButton.current?.focus();
    setOpen(true);
  }

  useEffect(() => {
    const openAfterAdd = (event: Event) => {
      const trigger = (event as CustomEvent<HTMLElement | null>).detail;
      show(trigger);
    };
    window.addEventListener(cartAddedEvent, openAfterAdd);
    return () => window.removeEventListener(cartAddedEvent, openAfterAdd);
  }, []);

  function openFromHeader(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey || !dialog.current?.showModal) return;
    event.preventDefault();
    show(event.currentTarget);
  }

  function close() { dialog.current?.close(); }

  function restore() {
    setOpen(false);
    const target = origin.current;
    if (target?.isConnected && !target.matches(':disabled')) target.focus();
    else link.current?.focus();
    origin.current = null;
  }

  return <>
    <a className="header-cart" ref={link} href="/carrito" aria-haspopup="dialog" aria-current={current ? 'page' : undefined}
      onClick={openFromHeader}>
      <CartIcon /><span>Carrito</span>{' '}<strong>{count.toLocaleString('es-MX')}</strong>{' '}
      <span className="sr-only">{count === 1 ? 'artículo' : 'artículos'}</span>
    </a>
    <dialog className="cart-drawer" ref={dialog} aria-labelledby={titleId} onClose={restore}
      onKeyDown={event => {
        if (event.key !== 'Tab') return;
        const first = closeButton.current;
        const last = event.currentTarget.querySelector<HTMLButtonElement>('.drawer-footer button');
        const boundary = event.shiftKey ? first : last;
        const next = event.shiftKey ? last : first;
        if (next && document.activeElement === boundary) {
          event.preventDefault();
          next.focus();
        }
      }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="drawer-frame">
        <div className="drawer-header">
          <h2 id={titleId}>Tu carrito</h2>
          <button type="button" ref={closeButton} className="drawer-close" aria-label="Cerrar carrito" onClick={close}>×</button>
        </div>
        {open && <DrawerContents close={close} closeButton={closeButton.current} />}
      </div>
    </dialog>
  </>;
}
