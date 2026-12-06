import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { payLabels, shipLabels, type AdminOrder, type PaymentException } from '../../data/admin-commerce';
import {
  CommercialError, displayDate, mxn, Pages, PaymentTable, SaleTable, useAdminWrite, useCommercial, WriteMessages,
  type WorkspaceProps,
} from './CommercialCommon';
import { PaymentExceptionTable } from './PaymentExceptions';
import ManualFulfillment from './ManualFulfillment';

const exceptions: Record<string, string> = {
  reservation_expired: 'Reserva vencida', payment_rejected: 'Pago rechazado', payment_cancelled: 'Pago cancelado',
  approved_without_reservation: 'Pago aprobado sin reserva vigente', multiple_approved_payments: 'Más de un pago aprobado',
  payment_refunded: 'Reembolso confirmado', payment_partially_refunded: 'Reembolso parcial confirmado',
  payment_disputed: 'Pago en disputa', payment_charged_back: 'Contracargo confirmado', admin_review: 'Revisión solicitada',
  dispute_resolved_requires_review: 'Disputa resuelta. Continúa la revisión operativa.', cancelled_by_admin: 'Cancelado por administración',
};
const historyLabels: Record<string, string> = {
  order_created: 'Pedido creado', reservation_expired: 'Reserva vencida', payment_observed: 'Pago verificado',
  prepare: 'Inicio de preparación', ready_dispatch: 'Listo para despacho', cancel: 'Cancelado por administración',
  flag_review: 'Enviado a revisión', note: 'Nota operativa', refund_request: 'Solicitud interna de revisión de reembolso',
  reconcile_claim: 'Conciliación solicitada', reconciled: 'Resultado de conciliación', reconciliation_failed: 'Conciliación fallida',
  preference_recovery_required: 'Preferencia por verificar',
};

function Changes({ order, refresh, blocked, ...props }: WorkspaceProps & { order: AdminOrder; refresh: () => void; blocked: boolean }) {
  const [action, setAction] = useState('note');
  const update = useAdminWrite(props, refresh);
  const choices: [string, string][] = [['note', 'Guardar nota operativa']];
  if (!blocked && order.payment === 'approved' && !order.exception && order.fulfillment === 'ready') choices.push(['prepare', 'Marcar en preparación']);
  if (!blocked && order.payment === 'approved' && !order.exception && order.fulfillment === 'preparing') choices.push(['ready_dispatch', 'Marcar listo para despacho']);
  if (order.can_cancel) choices.push(['cancel', 'Cancelar pedido impago']);
  if (!['cancelled','shipped','delivered'].includes(order.fulfillment)) choices.push(['flag_review', 'Enviar a revisión manual']);
  if (['approved', 'partially_refunded'].includes(order.payment)) choices.push(['refund_request', 'Registrar solicitud de revisión de reembolso']);
  const selected = choices.some(([value]) => action === value) ? action : 'note';
  const reasonRequired = !['prepare', 'ready_dispatch'].includes(selected);
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await update.submit({ action: selected, reference: order.reference, note: String(form.get('note') ?? '') },
      selected === 'refund_request' ? 'Solicitud interna registrada. El estado financiero se conserva hasta verificar al proveedor.' : 'Operación registrada.');
  }
  return <section aria-label="Operaciones del pedido">
    <h3>Operaciones del pedido</h3>
    <form className="admin-panel commerce-filter" onSubmit={submit}>
      <div><label htmlFor="order-action">Acción</label><select id="order-action" value={selected} onChange={event => setAction(event.target.value)}>
        {choices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></div>
      <div><label htmlFor="order-note">{reasonRequired ? 'Motivo o nota' : 'Nota (opcional)'}</label>
        <input id="order-note" name="note" maxLength={200} required={reasonRequired} /></div>
      <button className="button" type="submit" disabled={update.busy}>Registrar acción</button>
      {selected === 'cancel' && <p>Esta acción libera las unidades reservadas del pedido identificado arriba.</p>}
    </form>
    <WriteMessages {...update} />
  </section>;
}

function Reconciliation({ order, enabled, refresh, paymentId, ...props }: WorkspaceProps & {
  order: AdminOrder; enabled?: boolean; refresh: () => void; paymentId?: string;
}) {
  const reconcile = useAdminWrite(props, refresh);
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget).get('paymentId');
    await reconcile.submit({ action: 'reconcile', reference: order.reference, paymentId: String(input) }, result => result === 'exception' ? 'La incidencia sigue abierta. Revisa el motivo registrado.' : 'Consulta verificada y registrada.');
  }
  if (!enabled) return <p className="notice">El proveedor externo no está configurado para conciliar.</p>;
  return <section aria-label="Conciliación de pago">
    <h3>Conciliación de pago</h3>
    <form className="admin-panel commerce-filter" onSubmit={submit}>
      <div><label htmlFor="reconcile-payment">ID de pago de proveedor</label>
        <input id="reconcile-payment" name="paymentId" inputMode="numeric" pattern="[0-9]{1,20}"
          maxLength={20} required defaultValue={paymentId ?? order.payments[0]?.provider_id} /></div>
      <button className="button secondary" disabled={reconcile.busy} type="submit">Consultar y conciliar</button>
    </form>
    <WriteMessages {...reconcile} />
  </section>;
}

export default function OrderDetail({ reference, close, ...props }: WorkspaceProps & { reference: string; close: () => void }) {
  const [offset, setOffset] = useState(0);
  const query = useCommercial<AdminOrder>(props, { action: 'detail', reference, offset });
  const [incidentOffset, setIncidentOffset] = useState(0);
  const incidents = useCommercial<PaymentException[]>(props, { action: 'exceptions', reference, offset: incidentOffset });
  const firstOpen = incidents.result?.find(item => !item.resolved_at);
  const refresh = () => { query.retry(); incidents.retry(); };
  const [copyStatus, setCopyStatus] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [reference]);
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setCopyStatus('Copiado al portapapeles.'); }
    catch { setCopyStatus('El navegador no permite copiar. Puedes seleccionar el texto de este pedido.'); }
  }

  const order = query.result;
  const address = order?.address;
  const delivery = address ? [
    address.street, address.exterior, address.interior, address.neighborhood, address.municipality, address.state, address.postal_code, address.instructions,
  ].filter(Boolean).join(', ') : undefined;
  const reserve = order?.reservation;
  return <section className="commerce-detail" aria-label="Detalle del pedido">
    <div className="shop-actions"><h3 ref={heading} tabIndex={-1}>{reference}</h3>
      <button className="button secondary" onClick={close}>Volver al listado</button>
      {order && <button className="text-button" onClick={() => void copy(reference)}>Copiar referencia</button>}
    </div>
    {copyStatus && <p role="status">{copyStatus}</p>}
    {query.error ? <CommercialError error={query.error} retry={query.retry} /> : !order ? <p role="status">Cargando pedido…</p> : <>
      <div className="commerce-detail-grid">
        <section className="admin-panel" aria-label="Resumen del pedido">
          <h3>Resumen del pedido</h3>
          <dl className="commerce-data">
            <div><dt>Fecha</dt><dd>{displayDate(order.created_at)}</dd></div>
            <div><dt>Pago</dt><dd>{payLabels[order.payment]}</dd></div>
            <div><dt>Cumplimiento</dt><dd>{shipLabels[order.fulfillment]}</dd></div>
            <div><dt>Subtotal</dt><dd>{mxn(order.subtotal_cents)}</dd></div>
            <div><dt>Entrega</dt><dd>{mxn(order.delivery_cents)}</dd></div>
            <div><dt>Total</dt><dd>{mxn(order.total_cents)}</dd></div>
            <div><dt>Reserva</dt><dd>{reserve?.held ?? 0} retenidas · {reserve?.allocated ?? 0} asignadas · {reserve?.released ?? 0} liberadas</dd></div>
          </dl>
          {order.exception && <p className="notice">{exceptions[order.exception] ?? 'Incidencia operativa registrada'}</p>}
        </section>
        <section className="admin-panel" aria-label="Contacto y entrega">
          <h3>Contacto y entrega</h3>
          <dl className="commerce-data">
            <div><dt>Nombre</dt><dd>{order.contact.name}</dd></div>
            <div><dt>Correo</dt><dd>{order.contact.email}</dd></div>
            {order.contact.phone && <div><dt>Teléfono</dt><dd>{order.contact.phone}</dd></div>}
            <div><dt>Método</dt><dd>{order.delivery_method === 'pickup' ? 'Recolección local' : 'Entrega manual'}</dd></div>
            {delivery && <div><dt>Dirección</dt><dd>{delivery}</dd></div>}
          </dl>
          {delivery && <button className="text-button" onClick={() => void copy(order.contact.name + '\n' + delivery)}>Copiar datos de entrega</button>}
        </section>
      </div>
      <h3>Productos comprados</h3>
      <SaleTable label="Productos comprados" columns={['SKU', 'Producto', 'Cantidad', 'Precio unitario']}
        rows={order.items.map(item => ({ id: item.sku, cells: [item.sku, item.name, item.quantity, mxn(item.unit_cents)] }))} />
      <Changes order={order} refresh={refresh} blocked={!incidents.result || !!firstOpen} {...props} />
      <ManualFulfillment order={order} refresh={refresh} blocked={!incidents.result || !!firstOpen} {...props} />
      <h3>Intentos de pago</h3>
      <SaleTable label="Intentos de pago" columns={['Proveedor', 'Preferencia', 'Estado', 'Entorno', 'Fecha']}
        rows={order.attempts.map(item => ({ id: item.provider, cells: [item.provider, item.preference_id ?? 'Pendiente',
          ({ ready: 'Disponible', creating: 'En creación', review: 'Por verificar' } as Record<string,string>)[item.state] ?? item.state,
          item.environment, displayDate(item.created_at)] }))} />
      <h3>Pagos verificados</h3><PaymentTable rows={order.payments} />
      <h3>Incidencias de pago</h3>
      {firstOpen && <p className="notice">La preparación está en pausa. Verifica el pago con el proveedor y vuelve a conciliar por su ID.</p>}
      {incidents.error ? <CommercialError error={incidents.error} retry={incidents.retry} /> : incidents.result ? <>
        <PaymentExceptionTable rows={incidents.result.slice(0, 20)} />
        <Pages offset={incidentOffset} count={incidents.result.length} go={setIncidentOffset} />
      </> : <p role="status">Consultando incidencias…</p>}
      <Reconciliation key={firstOpen?.provider_id ?? 'payment'} {...props} order={order} enabled={query.provider} refresh={refresh} paymentId={firstOpen?.provider_id} />
      <h3>Historial y notas</h3>
      <SaleTable label="Historial y notas" columns={['Fecha', 'Acción', 'Responsable', 'Detalle']}
        rows={order.history.slice(0, 20).map(item => ({ id: item.id, cells: [displayDate(item.created_at),
          historyLabels[item.action] ?? 'Evento registrado', item.actor ?? 'Sistema',
          item.detail.request?.note ?? (item.detail.outcome === 'exception' ? 'Incidencia abierta' : undefined) ?? (item.detail.status && payLabels[item.detail.status]) ??
          (item.detail.before && item.detail.after && item.detail.before !== item.detail.after
            ? shipLabels[item.detail.before] + ' → ' + shipLabels[item.detail.after] : '—'),
        ] }))} />
      <Pages offset={offset} count={order.history.length} go={setOffset} />
    </>}
  </section>;
}
