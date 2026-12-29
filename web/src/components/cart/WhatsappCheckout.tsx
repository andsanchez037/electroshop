import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { loadProducts } from '../../data/catalog';
import { cartSignature, reconcileCart, type Delivery } from '../../data/cart';
import { cart, useCart } from '../../data/cart-store';
import { chatOrdersEnabled, sendChatOrder, validPhone } from '../../data/chat-order';
import { newFolio, validateWhatsappContact, whatsappLimits, whatsappOrderUrl, type WhatsappContact } from '../../data/whatsapp-order';
import { CatalogStatus, EmptyCart, OrderSummary, ShoppingLines, useShoppingCatalog } from './CartContent';

const fields = { name: 'Tu nombre', phone: 'Teléfono o WhatsApp', zip: 'Código postal', city: 'Ciudad y estado' } as const;
const autocomplete = { name: 'name', phone: 'tel-national', zip: 'postal-code', city: 'address-level2' } as const;
const limits = { ...whatsappLimits, phone: 40 };
type Fields = WhatsappContact & { phone: string };
type Field = keyof Fields;
const methods: Record<Delivery, string> = { shipping: 'Envío a domicilio', pickup: 'Recolección' };

export default function WhatsappCheckout({ number, loader = loadProducts }: { number: string; loader?: typeof loadProducts }) {
  const { lines, ready, memoryOnly } = useCart();
  const catalog = useShoppingCatalog(loader);
  const [method, setMethod] = useState<Delivery>('shipping');
  const [contact, setContact] = useState<Fields>({ name: '', phone: '', zip: '', city: '' });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [order, setOrder] = useState<{ url: string; folio: string; signature: string }>();
  const [registers, setRegisters] = useState<boolean>();
  const [receipt, setReceipt] = useState<'sending' | 'received' | 'manual'>('manual');
  const [cleared, setCleared] = useState(false);
  const [notice, setNotice] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (order || cleared) title.current?.focus(); }, [order, cleared]);
  useEffect(() => {
    let active = true;
    void chatOrdersEnabled().then(enabled => { if (active) setRegisters(enabled); });
    return () => { active = false; };
  }, []);
  const reviewed = reconcileCart(lines, catalog.products);
  const blocked = reviewed.some(line => line.issue);
  const visible = ['name', ...(registers ? ['phone'] : []), ...(method === 'shipping' ? ['zip', 'city'] : [])] as Field[];

  function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked) return;
    const validation: Partial<Record<Field, string>> = validateWhatsappContact(contact, method);
    if (registers && !validPhone(contact.phone)) validation.phone = 'Escribe un teléfono mexicano de 10 dígitos.';
    setErrors(validation);
    const first = visible.find(field => validation[field]);
    if (first) {
      requestAnimationFrame(() => document.getElementById(`whatsapp-${first}`)?.focus());
      return;
    }
    const folio = newFolio();
    const url = whatsappOrderUrl(number, reviewed, method, contact, folio);
    const signature = cartSignature(lines);
    if (registers) {
      setReceipt('sending');
      void sendChatOrder({ key: crypto.randomUUID(), folio, name: contact.name.replace(/\s+/g, ' ').trim(), phone: contact.phone.trim(), method,
        ...(method === 'shipping' ? { zip: contact.zip.trim(), city: contact.city.replace(/\s+/g, ' ').trim() } : {}), items: lines,
      }).then(received => {
        setReceipt(received ? 'received' : 'manual');
        // El pedido ya está registrado: vaciar el carrito evita duplicarlo al recargar.
        if (received) void cart.clear(signature);
      });
    }
    // Se abre dentro del clic: una espera previa haría que el navegador bloquee la ventana.
    window.open(url, '_blank', 'noopener,noreferrer');
    setNotice('');
    setOrder({ url, folio, signature });
  }

  if (cleared) return <section className="shop-panel shop-receipt">
    <h2 tabIndex={-1} ref={title}>Carrito vacío</h2>
    <p>Continúa tu pedido <strong>{order?.folio}</strong> en la conversación de WhatsApp.</p>
    <a className="button" href="/catalogo">Volver al catálogo</a>
  </section>;
  if (order) return <section className="shop-panel shop-receipt">
    <h2 tabIndex={-1} ref={title}>{receipt === 'received' ? 'Recibimos tu pedido' : receipt === 'sending' ? 'Registrando tu pedido…' : 'Termina tu pedido en WhatsApp'}</h2>
    <p>Folio <strong>{order.folio}</strong></p>
    <p role="status">{receipt === 'received' ? 'Te escribiremos para confirmar existencias, entrega y forma de pago. Si prefieres, continúa ahora por WhatsApp.'
      : receipt === 'sending' ? 'Espera un momento.' : registers ? 'No pudimos registrar tu pedido automáticamente. Envíalo por WhatsApp para que lo recibamos.' : ''}</p>
    {receipt === 'manual' && <p>Toca <strong>enviar</strong> en WhatsApp para que recibamos tu pedido. Ahí confirmamos existencias, entrega y forma de pago.</p>}
    {notice && <p className="notice" role="alert">{notice}</p>}
    <div className="shop-actions">
      <a className="button" href={order.url} target="_blank" rel="noopener noreferrer">Abrir WhatsApp de nuevo</a>
      {receipt === 'received' && <a className="button secondary" href="/catalogo">Volver al catálogo</a>}
      {receipt === 'manual' && <><button className="button secondary" type="button" onClick={() => {
        void cart.clear(order.signature).then(failure => { if (failure) setNotice(failure); else setCleared(true); });
      }}>Ya lo envié, vaciar carrito</button>
      <button className="text-button" type="button" onClick={() => { setNotice(''); setOrder(undefined); }}>Modificar pedido</button></>}
    </div>
    {receipt === 'manual' && <p className="shop-fine-print">Tu carrito se conserva hasta que lo vacíes.</p>}
  </section>;
  if (!ready || registers === undefined) return <p role="status" className="empty">Cargando carrito…</p>;
  if (!lines.length) return <EmptyCart />;
  if (catalog.status !== 'ready') return <CatalogStatus status={catalog.status} retry={catalog.retry} />;
  return <>
    {memoryOnly && <p className="notice">El navegador bloquea el guardado del carrito. Evita recargar antes de enviar tu pedido.</p>}
    <div className="shop-layout">
      <section className="checkout-step" aria-labelledby="whatsapp-order-title">
        <h2 id="whatsapp-order-title">Revisa y envía tu pedido</h2>
        <ShoppingLines lines={reviewed} />
        <form className="shop-panel delivery-form whatsapp-form" onSubmit={send} noValidate>
          <fieldset className="delivery-methods"><legend>Método de entrega</legend>{(Object.keys(methods) as Delivery[]).map(option =>
            <label key={option}><input type="radio" name="delivery-option" checked={method === option}
              onChange={() => { setMethod(option); setErrors({}); }} />
              <span>{methods[option]}</span><strong>{option === 'shipping' ? 'Por cotizar' : 'Por acordar'}</strong>
            </label>)}</fieldset>
          <div className="delivery-fields">{visible.map(key => <div key={key}>
            <label htmlFor={`whatsapp-${key}`}>{fields[key]}</label>
            <input id={`whatsapp-${key}`} type={key === 'phone' ? 'tel' : 'text'} inputMode={key === 'zip' ? 'numeric' : undefined} required
              autoComplete={autocomplete[key]} maxLength={limits[key]} value={contact[key]}
              aria-invalid={errors[key] ? true : undefined} aria-describedby={errors[key] ? `whatsapp-error-${key}` : undefined}
              onChange={event => { setContact({ ...contact, [key]: event.target.value }); setErrors({ ...errors, [key]: undefined }); }} />
            {errors[key] && <p className="shop-warning" id={`whatsapp-error-${key}`}>{errors[key]}</p>}
          </div>)}</div>
          <p className="shop-fine-print">{registers ? 'Guardamos tu pedido y tus datos de contacto para atenderlo. También se abre WhatsApp con el pedido escrito.'
            : 'Estos datos solo se agregan al mensaje que envías por WhatsApp. El sitio no los guarda.'} <a className="text-button" href="/privacidad/">Aviso de privacidad</a></p>
          {blocked && <p className="shop-warning">Resuelve en el carrito los cambios de disponibilidad para continuar.</p>}
          <div className="shop-actions">
            <a href="/carrito" className="button secondary">Editar carrito</a>
            <button className="button" type="submit" disabled={blocked}>{registers ? 'Hacer pedido' : 'Enviar pedido por WhatsApp'}</button>
          </div>
        </form>
      </section>
      <OrderSummary lines={reviewed} totalLabel="Total sin envío">
        <p className="shop-fine-print">El envío y el pago se acuerdan por WhatsApp. Los precios y las existencias se confirman en la conversación.</p>
      </OrderSummary>
    </div>
  </>;
}
