import { useId, useState, type SubmitEvent } from 'react';
import type { CommercialPayload } from '../../data/admin-commerce';
import { CommercialError, displayDate, Pages, SaleTable, useAdminWrite, useCommercial, WriteMessages, type WorkspaceProps } from './CommercialCommon';

const status: Record<string, string> = { queued: 'En cola', processing: 'Procesando', accepted: 'Aceptada por el proveedor', delivered: 'Entregada',
  bounced: 'Rebotada', failed: 'Fallida', ambiguous: 'Resultado por verificar' };
const channel: Record<string, string> = { email: 'Correo', whatsapp: 'WhatsApp' };
const events: Record<string, string> = { order_received: 'Pedido recibido', payment_pending: 'Pago pendiente', payment_approved: 'Pago verificado',
  payment_rejected: 'Pago rechazado', order_cancelled: 'Pedido cancelado', preparing: 'Pedido en preparación', ready_pickup: 'Listo para recoger',
  dispatched: 'Pedido despachado', tracking_available: 'Guía disponible', delivered: 'Entrega registrada', delivery_exception: 'Incidencia de entrega',
  refund_verified: 'Reembolso verificado', partial_refund_verified: 'Reembolso parcial verificado' };
const errors: Record<string, string> = { rate_limited: 'Límite temporal del proveedor', rejected: 'Solicitud rechazada por el proveedor',
  response_uncertain: 'Respuesta incierta del proveedor', template_unavailable: 'Plantilla no disponible', recipient_unavailable: 'Destinatario no disponible',
  lease_expired: 'Procesamiento interrumpido', provider_bounced: 'Rebote confirmado', provider_failed: 'Fallo confirmado por el proveedor' };
const actions: Record<string, string> = { ...status, claimed: 'Procesamiento iniciado', manual_retry: 'Reintento manual', provider_event: 'Confirmación del proveedor' };
type Row = { id: string; event: string; channel: string; status: string; failure: string | null; reference: string; attempt_count: number; created_at: string; can_retry: boolean };
type Attempt = { id: number; action: string; attempt: number; failure: string | null; occurred_at: string };

export default function NotificationWorkspace(props: WorkspaceProps) {
  const form = useId();
  const [filters, setFilters] = useState<CommercialPayload>({});
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string>();
  const list = useCommercial<Row[]>(props, { action: 'notification_list', ...filters, offset });
  const history = useCommercial<Attempt[]>(props, selected ? { action: 'notification_history', id: selected } : null);
  const update = useAdminWrite(props, () => { list.retry(); history.retry(); });
  const row = list.result?.find(item => item.id === selected);

  function search(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSelected(undefined);
    setOffset(0);
    setFilters({ reference: String(data.get('reference')).trim().toUpperCase(), status: String(data.get('status')), channel: String(data.get('channel')) });
  }

  return <section className="commerce-workspace" aria-label="Notificaciones transaccionales">
    <h2>Notificaciones transaccionales</h2>
    <form className="admin-panel commerce-filter" onSubmit={search}>
      <div><label htmlFor={form + 'ref'}>Referencia del pedido</label><input id={form + 'ref'} name="reference" maxLength={19} autoComplete="off" /></div>
      <div><label htmlFor={form + 'status'}>Estado de entrega</label><select id={form + 'status'} name="status"><option value="">Todos</option>
        {Object.entries(status).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
      <div><label htmlFor={form + 'channel'}>Canal</label><select id={form + 'channel'} name="channel"><option value="">Todos</option>
        {Object.entries(channel).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
      <button className="button secondary">Aplicar filtros</button>
    </form>
    {list.error ? <CommercialError error={list.error} retry={list.retry} /> : list.result ? <>
      <SaleTable label="Historial de notificaciones" columns={['Pedido', 'Evento', 'Canal', 'Estado', 'Intentos', 'Fecha']} rows={list.result.slice(0, 20).map(item => ({
        id: item.id, cells: [item.reference, <button className="text-button" aria-label={'Ver ' + (events[item.event] ?? item.event) + ' del pedido ' + item.reference}
          onClick={() => setSelected(item.id)}>{events[item.event] ?? item.event}</button>, channel[item.channel], status[item.status], item.attempt_count, displayDate(item.created_at)],
      }))} />
      <Pages offset={offset} count={list.result.length} go={value => { setSelected(undefined); setOffset(value); }} />
    </> : <p role="status">Consultando notificaciones…</p>}
    {row && <section className="admin-panel" aria-label="Intentos de notificación">
      <h3>Intentos de notificación · {row.reference}</h3>
      {row.failure && <p className="notice">{errors[row.failure] ?? 'Incidencia registrada'}</p>}
      {row.status === 'ambiguous' && <p>Verifica el resultado en el proveedor. El intento espera confirmación antes de volver a enviar.</p>}
      {row.can_retry && <button className="button secondary" disabled={update.busy} onClick={() => void update.submit({
        action: 'notification_retry', id: row.id }, 'Reintento registrado para el siguiente ciclo.')}>Solicitar reintento</button>}
      {history.error ? <CommercialError error={history.error} retry={history.retry} /> : history.result ? <SaleTable label="Intentos de notificación"
        columns={['Movimiento', 'Intento', 'Fecha', 'Incidencia']} rows={history.result.map(item => ({ id: item.id,
          cells: [actions[item.action] ?? 'Operación registrada', item.attempt, displayDate(item.occurred_at), item.failure ? errors[item.failure] : '—'] }))} />
        : <p role="status">Consultando intentos…</p>}
    </section>}
    <WriteMessages {...update} />
  </section>;
}
