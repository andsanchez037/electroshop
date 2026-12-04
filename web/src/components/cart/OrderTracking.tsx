import { useEffect, useRef, useState } from 'react';
import { formatCents } from '../../data/cart';
import { cart } from '../../data/cart-store';
import {
  checkoutRequest, CheckoutError, currentCapability, forgetCapability, paymentRedirect, shippingLabels, trackingToken, type Order, type PaymentRedirect,
} from '../../data/checkout-client';
import { actionMessage, OrderLines, SaveTrackingLink } from './GuestCheckout';

const payments: Record<string, string> = {
  pending: 'Verificación de pago pendiente', in_process: 'Pago en proceso', approved: 'Pago confirmado',
  rejected: 'Pago rechazado', cancelled: 'Pago cancelado', refunded: 'Pago reembolsado',
  partially_refunded: 'Pago reembolsado parcialmente', disputed: 'Pago en disputa', charged_back: 'Pago en contracargo', unknown: 'Pago en revisión',
};
const fulfillment: Record<string, string> = {
  awaiting_payment: 'En espera de verificación', ready: 'Listo para preparación', preparing: 'En preparación',
  ready_for_dispatch: 'Listo para despacho', shipped: 'Enviado', delivered: 'Entregado', cancelled: 'Cancelado', manual_review: 'En revisión',
};
const date = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long', timeStyle: 'short' });

export default function OrderTracking() {
  const [token, setToken] = useState<string>();
  const [order, setOrder] = useState<Order>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  const activeToken = useRef<string | undefined>(undefined);

  useEffect(() => {
    function readLink() {
      const access = trackingToken();
      if (access && access === activeToken.current) return;
      activeToken.current = access;
      setOrder(undefined);
      setToken(access);
      setStatus(access ? 'loading' : 'missing');
    }
    readLink();
    window.addEventListener('hashchange', readLink);
    window.addEventListener('popstate', readLink);
    window.addEventListener('pageshow', readLink);
    return () => {
      window.removeEventListener('hashchange', readLink);
      window.removeEventListener('popstate', readLink);
      window.removeEventListener('pageshow', readLink);
    };
  }, []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    let timer: number | undefined;
    async function load() {
      try {
        const result = await checkoutRequest<Order>('commercial-checkout', { action: 'get', token });
        if (!active || activeToken.current !== token) return;
        setOrder(result);
        setStatus('ready');
        if (result.payment === 'approved') {
          const capability = currentCapability();
          if (capability && capability.token === token) {
            await cart.clear(capability.cart, () => active && activeToken.current === token);
            if (active && activeToken.current === token) forgetCapability();
          }
        } else if (['pending', 'in_process'].includes(result.payment) && result.fulfillment === 'awaiting_payment') {
          timer = window.setTimeout(load, 12000);
        }
      } catch (error) {
        if (active && activeToken.current === token) setStatus(error instanceof CheckoutError && error.status === 404 ? 'missing' : 'error');
      }
    }
    void load();
    return () => { active = false; window.clearTimeout(timer); };
  }, [token, attempt]);

  async function resume() {
    if (!token || pending.current) return;
    pending.current = true;
    setRetrying(true);
    setNotice('');
    try {
      const result = await checkoutRequest<PaymentRedirect>('crear-pago', { action: 'resume', token });
      if (activeToken.current !== token) return;
      paymentRedirect(result, token);
    } catch (error) { setNotice(actionMessage(error)); }
    finally { pending.current = false; setRetrying(false); }
  }

  if (status === 'loading') return <p role="status">Consultando el estado del pedido…</p>;
  if (status === 'missing') return <section className="empty"><h2>Pedido no disponible</h2>
    <p>Abre el enlace seguro que guardaste antes de ir al pago.</p><a href="/checkout" className="button secondary">Volver al checkout</a>
    <p><a href="/pedido/recuperar/">Recuperar seguimiento por correo</a></p>
  </section>;
  if (status === 'error' || !order || !token) return <section className="empty"><h2>No pudimos verificar el pedido</h2>
    <button className="button secondary" onClick={() => setAttempt(attempt + 1)}>Actualizar estado</button>
  </section>;
  const canResume = order.fulfillment === 'awaiting_payment' && order.payment === 'pending' && order.resume_allowed
    && Date.parse(order.expires_at) > Date.now();
  const terminal = ['rejected', 'cancelled', 'refunded'].includes(order.payment) || order.fulfillment === 'cancelled';
  return <section className="shop-panel shop-receipt tracking-panel">
    {order.simulation && <p className="notice">Entorno de prueba. Los pagos mostrados aquí no son cobros comerciales.</p>}
    <h2 aria-live="polite">{payments[order.payment] ?? payments.unknown}</h2>
    <p><strong>{order.reference}</strong> · <time dateTime={order.created_at}>{date.format(new Date(order.created_at))}</time></p>
    <OrderLines items={order.items} />
    <dl><div><dt>Total MXN</dt><dd>{formatCents(order.total_cents)}</dd></div>
      <div><dt>Preparación</dt><dd>{order.delivery_method === 'pickup' && order.fulfillment === 'ready_for_dispatch'
        ? 'Listo para recoger' : fulfillment[order.fulfillment] ?? fulfillment.manual_review}</dd></div>
      {order.delivery_method && <div><dt>Método</dt><dd>{order.delivery_method === 'pickup' ? 'Recolección local' : 'Entrega a domicilio'}</dd></div>}
      {order.shipping_service && <div><dt>Servicio</dt><dd>{order.shipping_carrier} · {order.shipping_service}</dd></div>}
      {order.estimated_days != null && <div><dt>Plazo estimado del servicio</dt><dd>{order.estimated_days} {order.estimated_days === 1 ? 'día' : 'días'}</dd></div>}
      {order.shipping && <>
        <div><dt>Seguimiento</dt><dd>{shippingLabels[order.shipping.status] ?? 'En revisión'}</dd></div>
        {order.shipping.carrier && <div><dt>Paquetería</dt><dd>{order.shipping.carrier}</dd></div>}
        {order.shipping.tracking_number && <div><dt>Número de guía</dt><dd>{order.shipping.tracking_number}</dd></div>}
        {order.shipping.delivered_at && <div><dt>{order.delivery_method === 'pickup' ? 'Fecha de recolección' : 'Fecha de entrega'}</dt>
          <dd><time dateTime={order.shipping.delivered_at}>{date.format(new Date(order.shipping.delivered_at))}</time></dd></div>}
      </>}
    </dl>
    <p>Guarda el enlace de seguimiento. Permite consultar el pedido sin iniciar sesión.</p>
    <SaveTrackingLink token={token} />
    {notice && <p role="alert" className="notice">{notice}</p>}
    <div className="shop-actions">
      <button className="button secondary" onClick={() => setAttempt(attempt + 1)}>Actualizar estado</button>
      {canResume && <button className="button" onClick={() => void resume()} disabled={retrying}>
        {retrying ? 'Consultando…' : 'Volver al pago'}
      </button>}
      {terminal && <a className="button secondary" href="/checkout" onClick={() => {
        if (currentCapability()?.token === token) forgetCapability();
      }}>Volver al carrito de compra</a>}
    </div>
  </section>;
}
