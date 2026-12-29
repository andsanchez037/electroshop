import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { cartSignature, formatCents } from '../../data/cart';
import { cart, useCart } from '../../data/cart-store';
import {
  checkoutRequest, CheckoutError, checkoutSettings, currentCapability, forgetCapability, newCapability,
  paymentRedirect, trackingPath, type Line, type Order, type PaymentRedirect, type Quote, type Settings,
} from '../../data/checkout-client';
import { addressLength, addressLimits } from '../../data/checkout-address';
import Checkout from './Checkout';
import WhatsappCheckout from './WhatsappCheckout';
import { ordersWhatsapp } from '../../data/whatsapp-order';
import { EmptyCart } from './CartContent';
import { policyKeys, policyNames, policyRoute, type PolicySet } from '../../data/business';

export function OrderLines({ items }: { items: Line[] }) {
  return <ul className="receipt-items" aria-label="Productos del pedido">{items.map(item => <li key={item.sku}>
    <span>{item.quantity} × {item.name}{' '}<small>{item.sku}</small></span>
    <strong>{formatCents(item.unit_cents * item.quantity)}</strong>
  </li>)}</ul>;
}

const addressFields = [
  { name: 'postal_code', label: 'Código postal', autocomplete: 'postal-code', limit: addressLimits.postal_code, pattern: '[0-9]{5}' },
  { name: 'state', label: 'Estado', autocomplete: 'address-level1', limit: addressLimits.state },
  { name: 'municipality', label: 'Municipio o ciudad', autocomplete: 'address-level2', limit: addressLimits.municipality },
  { name: 'neighborhood', label: 'Colonia', autocomplete: 'address-level3', limit: addressLimits.neighborhood },
  { name: 'street', label: 'Calle', autocomplete: 'address-line1', limit: addressLimits.street },
  { name: 'exterior', label: 'Número exterior', autocomplete: 'off', limit: addressLimits.exterior },
  { name: 'interior', label: 'Número interior (opcional)', autocomplete: 'off', limit: addressLimits.interior, optional: true },
  { name: 'instructions', label: 'Instrucciones de entrega (opcional)', autocomplete: 'off', limit: addressLimits.instructions, optional: true },
];

export function actionMessage(error: unknown) {
  switch ((error as CheckoutError | undefined)?.code) {
    case 'unavailable': return 'La selección ya no está disponible en esas cantidades. Revisa el carrito o consulta el estado de un pedido anterior.';
    case 'invalid_input': return 'Revisa tus datos de contacto, la dirección y las cantidades.';
    case 'quote_changed': return 'El importe cambió. Vuelve a cotizar y revisa el nuevo total antes de pagar.';
    case 'payment_exception_open': return 'El pago está en revisión. Conserva el enlace y consulta el estado antes de intentarlo otra vez.';
    case 'payment_review': return 'Estamos verificando el acceso al pago. Conserva el enlace de seguimiento y vuelve a consultarlo antes de intentar otro pedido.';
    case 'request_conflict': return 'Ya hay una solicitud con otros datos. Consulta el pedido existente antes de continuar.';
    case 'commercial_disabled': return 'El checkout comercial está deshabilitado. El carrito se conserva.';
    case 'package_unavailable': return 'La paquetería requiere medidas verificadas para este pedido. Elige otra opción de entrega.';
    case 'shipping_provider_unavailable': return 'La consulta de la paquetería no está disponible. Prueba de nuevo o elige otra opción de entrega.';
    case 'policies_required': return 'Revisa las condiciones y el aviso de privacidad vigentes antes de preparar el pago.';
    default: return 'No pudimos completar la consulta. Tu carrito se conserva. Intenta de nuevo.';
  }
}

export function SaveTrackingLink({ token }: { token: string }) {
  const [status, setStatus] = useState('');
  const [showLink, setShowLink] = useState(false);
  const path = trackingPath(token);
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setStatus('Enlace copiado.');
    } catch {
      setShowLink(true);
      setStatus('Selecciona y copia el enlace.');
    }
  }
  return <div className="tracking-share">
    <div className="shop-actions">
      <a href={path} target="_blank" rel="noopener noreferrer">Abrir enlace seguro de seguimiento</a>
      <button className="button secondary" type="button" onClick={() => void copy()}>Copiar enlace</button>
    </div>
    {status && <p role="status">{status}</p>}
    {showLink && <label>Enlace del pedido<input readOnly value={new URL(path, window.location.origin).href} onFocus={event => event.currentTarget.select()} /></label>}
  </div>;
}

function GuestCheckout({ settings, publishedVersions, publishedDigests }: { settings: Settings;
  publishedVersions?: PolicySet['versions']; publishedDigests?: PolicySet['publishedDigests'] }) {
  const [method, setMethod] = useState(settings.pickup ? 'pickup' : 'manual');
  const [review, setReview] = useState<{ signature: string; quote: Quote; method: string }>();
  const [rateId, setRateId] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(currentCapability);
  const [payment, setPayment] = useState<{ reference: string; token: string }>();
  const paymentTitle = useRef<HTMLHeadingElement>(null);
  const pending = useRef(false);
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  const { lines, ready } = useCart();
  const signature = cartSignature(lines);
  const current = review?.signature === signature && review.method === method ? review.quote : undefined;
  const selectedRate = current?.choices?.find(choice => choice.id === rateId);
  const deliveryCents = selectedRate?.cents ?? current?.delivery_cents;
  const totalCents = selectedRate && current ? current.subtotal_cents + selectedRate.cents : current?.total_cents;

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    const fields = new FormData(event.currentTarget);
    setNotice('');
    setBusy(true);
    try {
      cart.sync();
      const items = cart.getSnapshot().lines;
      const selection = cartSignature(items);
      const address = Object.fromEntries(addressFields.map(({ name }) => [name, fields.get(name)]));
      const details = { name: fields.get('name'), email: fields.get('email'), ...(method !== 'pickup' ? { phone: fields.get('phone'), address } : {}) };
      if (!current || selection !== signature) {
        const quote = await checkoutRequest<Quote>('commercial-checkout', { action: 'quote', items, method, ...(method === 'carrier' ? details : {}) });
        setRateId('');
        setReview({ quote, signature: selection, method });
        requestAnimationFrame(() => reviewTitle.current?.focus());
        return;
      }
      if (method === 'carrier' && !selectedRate) {
        setNotice('Selecciona un servicio de paquetería para continuar.');
        return;
      }
      if (draft && draft.cart !== selection) {
        try {
          await checkoutRequest<Order>('commercial-checkout', { action: 'get', token: draft.token });
          setNotice('Tu carrito cambió. Abre el seguimiento del pedido anterior antes de crear otro.');
          return;
        } catch (error) {
          if (!(error instanceof CheckoutError) || error.status !== 404) throw error;
        }
        forgetCapability();
        setDraft(undefined);
      }
      const capability = draft?.cart === selection ? draft : newCapability(selection);
      setDraft(capability);
      const result = await checkoutRequest<{ reference: string }>('crear-pago', {
        action: 'start', token: capability.token, key: capability.key, items, method, total: totalCents, ...details,
        ...(selectedRate ? { shippingGrant: selectedRate.grant } : {}),
        ...(settings.whatsapp && method !== 'pickup' && fields.get('whatsapp_consent') ? { whatsappConsent: true } : {}),
        ...(settings.policies ? { policy: { versions: settings.policies.fixture ? settings.policies.versions : publishedVersions, publishedDigests, terms: fields.has('terms'),
          privacy: fields.has('privacy'), marketing: fields.has('marketing') } } : {}),
      });
      setPayment({ reference: result.reference, token: capability.token });
      requestAnimationFrame(() => paymentTitle.current?.focus());
    } catch (error) {
      if ((error as CheckoutError | undefined)?.code === 'quote_changed') setReview(undefined);
      setNotice(actionMessage(error));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  if (payment) return <section className="shop-panel tracking-panel" aria-labelledby="checkout-payment">
    <h2 id="checkout-payment" ref={paymentTitle} tabIndex={-1}>Tu pedido está reservado</h2>
    <p><strong>{payment.reference}</strong></p>
    <p>Guarda el enlace privado antes de ir al pago. Puedes abrirlo en otra pestaña o usarlo si el navegador pierde tu sesión.</p>
    <SaveTrackingLink token={payment.token} />
    {notice && <p role="alert" className="notice">{notice}</p>}
    <button className="button" type="button" disabled={busy} onClick={async () => {
      if (pending.current) return;
      pending.current = true;
      setBusy(true);
      setNotice('');
      try {
        const result = await checkoutRequest<PaymentRedirect>('crear-pago', { action: 'resume', token: payment.token });
        paymentRedirect(result, payment.token);
      } catch (error) { setNotice(actionMessage(error)); }
      finally { setBusy(false); pending.current = false; }
    }}>{busy ? 'Verificando…' : 'Ir al proveedor de pago'}</button>
  </section>;
  if (!ready) return <p role="status">Cargando carrito…</p>;
  if (!lines.length) return <><EmptyCart />{draft && <p><a href={trackingPath(draft.token)}>Consultar pedido anterior</a></p>}</>;
  return <>
    {settings.simulatedProvider && <p className="notice">Proveedor simulado. Este entorno local no procesa cobros reales.</p>}
    {notice && <p role="alert" className="notice">{notice}</p>}
    <div className="shop-layout">
      <form className="checkout-step shop-panel delivery-form" onSubmit={submit}>
        <h2>Datos de contacto</h2>
        <div className="delivery-fields">
          <div><label htmlFor="guest-name">Nombre completo</label><input id="guest-name" name="name" required maxLength={120} autoComplete="name" /></div>
          <div><label htmlFor="guest-email">Correo electrónico</label><input id="guest-email" name="email" type="email" required maxLength={254} autoComplete="email" /></div>
        </div>
        <fieldset className="delivery-methods"><legend>Entrega</legend>
          {settings.pickup && <label><input type="radio" name="method" value="pickup" checked={method === 'pickup'} onChange={() => setMethod('pickup')} /> Recolección local</label>}
          {settings.manual && <label><input type="radio" name="method" value="manual" checked={method === 'manual'} onChange={() => setMethod('manual')} /> Entrega manual</label>}
          {settings.carrier && <label><input type="radio" name="method" value="carrier" checked={method === 'carrier'} onChange={() => setMethod('carrier')} /> Paquetería</label>}
        </fieldset>
        {method !== 'pickup' && <fieldset className="guest-address" onChange={() => { if (method === 'carrier') setReview(undefined); }}><legend>Dirección de entrega</legend>
          <div className="delivery-fields">
            <div><label htmlFor="guest-phone">Teléfono o WhatsApp</label><input id="guest-phone" name="phone" type="tel" required minLength={10} maxLength={40} autoComplete="tel" /></div>
            {addressFields.map(field => <div key={field.name}>
              <label htmlFor={'guest-' + field.name}>{field.label}</label>
              <input id={'guest-' + field.name} name={field.name} required={!field.optional} maxLength={field.pattern ? field.limit : field.limit * 2}
                onInput={event => {
                  const input = event.currentTarget;
                  input.setCustomValidity(addressLength(input.value) > field.limit ? 'Usa hasta ' + field.limit + ' caracteres.' : '');
                }}
                autoComplete={field.autocomplete} pattern={field.pattern} inputMode={field.pattern ? 'numeric' : undefined} />
            </div>)}
          </div>
        </fieldset>}
        {settings.whatsapp && method !== 'pickup' && <label><input type="checkbox" name="whatsapp_consent" /> Acepto recibir por WhatsApp actualizaciones de este pedido en el número indicado.</label>}
        {current?.choices && (current.choices.length ? <fieldset className="delivery-methods"><legend>Servicios disponibles</legend>
          {current.choices.map(choice => <label key={choice.id}><input type="radio" name="carrier-service" checked={rateId === choice.id}
            onChange={() => setRateId(choice.id)} /> {choice.name} · {choice.service} · {formatCents(choice.cents)}
            {choice.days !== null && <> · {choice.days} {choice.days === 1 ? 'día estimado' : 'días estimados'}</>}</label>)}
        </fieldset> : <p className="notice">La paquetería no devolvió servicios para esta dirección. Elige otra opción de entrega.</p>)}
        {current && settings.policies && <fieldset className="delivery-methods"><legend>Condiciones del pedido</legend>
          {settings.policies.fixture && <p className="notice">Versiones sintéticas para pruebas locales.</p>}
          <ul>{policyKeys.map(key => <li key={key}><a href={policyRoute(key)} target="_blank" rel="noopener noreferrer">{policyNames[key]} · versión {settings.policies?.versions[key]}</a></li>)}</ul>
          <label><input type="checkbox" name="terms" required /> Acepto los términos y las condiciones comerciales aplicables.</label>
          <label><input type="checkbox" name="privacy" required /> Leí el aviso de privacidad.</label>
          <label><input type="checkbox" name="marketing" /> Deseo recibir promociones por correo electrónico (opcional).</label>
        </fieldset>}
        <div className="shop-actions">
          <a href="/carrito" className="button secondary">Editar carrito</a>
          <button className="button" type="submit" disabled={busy || (method === 'carrier' && Boolean(current) && !selectedRate)}>
            {busy ? 'Verificando…' : current ? 'Preparar pago' : 'Cotizar pedido'}
          </button>
        </div>
      </form>
      <aside className="order-summary" aria-label="Resumen del pedido">
        <h2 tabIndex={-1} ref={reviewTitle}>Resumen del pedido</h2>
        {current ? <>
          <OrderLines items={current.items} />
          <dl><div><dt>Subtotal</dt><dd>{formatCents(current.subtotal_cents)}</dd></div>
            <div><dt>Entrega</dt><dd>{method === 'carrier' && !selectedRate ? 'Selecciona un servicio' : formatCents(deliveryCents ?? 0)}</dd></div>
            <div className="order-total"><dt>Total MXN</dt><dd>{method === 'carrier' && !selectedRate ? 'Pendiente' : formatCents(totalCents ?? 0)}</dd></div>
          </dl><p className="shop-fine-print">Impuestos incluidos.</p>
        </> : <p>Consulta el importe vigente de los productos y la entrega.</p>}
        {draft && <p><a href={trackingPath(draft.token)}>Consultar pedido anterior</a></p>}
      </aside>
    </div>
  </>;
}

export default function CheckoutEntry({ publishedVersions, publishedDigests, whatsapp = ordersWhatsapp }: { whatsapp?: string; publishedVersions?: PolicySet['versions']; publishedDigests?: PolicySet['publishedDigests'] } = {}) {
  const [settings, setSettings] = useState<Settings>();
  useEffect(() => {
    let active = true;
    void checkoutSettings().then(result => { if (active) setSettings(result); });
    return () => { active = false; };
  }, []);
  if (!settings) return <p role="status">Consultando opciones del pedido…</p>;
  if (settings.policies && !settings.policies.fixture && !policyKeys.every(key => settings.policies?.versions[key] === publishedVersions?.[key]
    && Boolean(publishedDigests?.[key]) && settings.policies?.publishedDigests?.[key] === publishedDigests?.[key])) {
    return <p role="alert" className="notice">Las condiciones publicadas se están actualizando. Tu carrito se conserva. Intenta más tarde.</p>;
  }
  if (settings.enabled) return <GuestCheckout settings={settings} publishedVersions={publishedVersions} publishedDigests={publishedDigests} />;
  if (whatsapp) return <WhatsappCheckout number={whatsapp} />;
  return <><p className="notice checkout-notice">Simulación. No se realizará ningún cobro ni se registrará un pedido real.</p><Checkout /></>;
}
