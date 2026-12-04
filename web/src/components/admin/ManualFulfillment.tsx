import { useState, type SubmitEvent } from 'react';
import { shippingLabels, type DeliveryChoice, type ShippingProgress } from '../../data/checkout-client';
import type { AdminOrder, CommercialPayload } from '../../data/admin-commerce';
import { CommercialError, displayDate, mxn, useAdminWrite, useCommercial, WriteMessages, type WorkspaceProps } from './CommercialCommon';

const progress: Record<string, string[]> = {
  dispatched: ['in_transit', 'out_for_delivery', 'deliver', 'exception', 'return'],
  in_transit: ['out_for_delivery', 'deliver', 'exception', 'return'],
  out_for_delivery: ['deliver', 'exception', 'return'],
  exception: ['in_transit', 'out_for_delivery', 'deliver', 'return'],
};
const labels: Record<string, string> = { ...shippingLabels, register: 'Registrar envío manual', dispatch: 'Confirmar despacho físico',
  deliver: 'Confirmar entrega', exception: 'Registrar incidencia de entrega', return: 'Confirmar devolución al remitente', pickup: 'Confirmar recolección' };

interface CarrierShipment { selected: boolean; service: string; carrier: string; available: boolean; status: string | null; provider_id: string | null;
  label_available: boolean; rejection?: string | null; rejected_operation?: string | null; rate_expired?: boolean }
const dimensions = [['weight_g', 'Peso (g)', 100000], ['length_cm', 'Largo (cm)', 300], ['width_cm', 'Ancho (cm)', 300], ['height_cm', 'Alto (cm)', 300]] as const;

export default function ManualFulfillment({ order, blocked, refresh, ...props }: WorkspaceProps & {
  order: AdminOrder; blocked: boolean; refresh: () => void;
}) {
  const [action, setAction] = useState('');
  const [labelError, setLabelError] = useState('');
  const [labelBusy, setLabelBusy] = useState(false);
  const [choices, setChoices] = useState<DeliveryChoice[]>([]);
  const [rate, setRate] = useState('');
  const query = useCommercial<ShippingProgress | null>(props, { action: 'shipping_read', reference: order.reference });
  const carrierQuery = useCommercial<CarrierShipment | null>(props, { action: 'carrier_details', reference: order.reference });
  const update = useAdminWrite(props, () => { query.retry(); carrierQuery.retry(); refresh(); });
  const shipment = query.result;
  const carrier = carrierQuery.result;
  const rejectedOperation = carrier?.rejected_operation;
  const eligible = !blocked && !order.exception && order.payment === 'approved' && order.fulfillment === 'ready_for_dispatch';
  const options = shipment ? progress[shipment.status] ?? (eligible && shipment.status === 'ready' ? ['dispatch'] : [])
    : eligible && carrier && !carrier.selected ? [order.delivery_method === 'pickup' ? 'pickup' : 'register'] : [];
  const selected = options.includes(action) ? action : options[0];

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const data = new FormData(event.currentTarget);
    const payload: CommercialPayload = { action: 'shipping_' + selected, reference: order.reference };
    if (selected === 'register') {
      payload.carrier = String(data.get('carrier') ?? '');
      payload.tracking = String(data.get('tracking') ?? '');
      for (const key of ['weight_g', 'length_cm', 'width_cm', 'height_cm']) {
        const value = data.get(key);
        if (value) payload[key] = Number(value);
      }
    }
    await update.submit(payload, 'Movimiento de entrega registrado.');
  }

  async function download() {
    setLabelBusy(true);
    setLabelError('');
    try {
      const { result } = await props.request<{ pdf: string }>({ action: 'carrier_label', reference: order.reference });
      const bytes = Uint8Array.from(atob(result.pdf), character => character.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = order.reference + '.pdf';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) { setLabelError(error instanceof Error ? error.message : 'No pudimos descargar la guía.'); }
    finally { setLabelBusy(false); }
  }

  async function reconcile(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await update.submit({ action: 'carrier_reconcile', reference: order.reference, provider_id: String(data.get('provider_id') ?? '') },
      'Consulta de conciliación registrada. Revisa el estado del envío.');
  }

  async function quote(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setChoices([]);
    setRate('');
    const data = new FormData(event.currentTarget);
    const measures = Object.fromEntries(dimensions.map(([key]) => [key, Number(data.get(key))]));
    await update.submit({ action: 'carrier_quote', reference: order.reference, ...measures,
      consignment_note: String(data.get('consignment_note')), package_type: String(data.get('package_type')) }, result => {
      const services = result as DeliveryChoice[];
      setChoices(services);
      return services.length ? 'Selecciona el servicio que confirmaste para este pedido.' : 'La paquetería no devolvió servicios disponibles.';
    });
  }

  async function selectRate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const choice = choices.find(value => value.id === rate);
    if (choice) await update.submit({ action: 'carrier_select', reference: order.reference, shippingGrant: choice.grant }, () => {
      setChoices([]);
      return 'Servicio seleccionado. El total del pedido se conserva.';
    });
  }

  return <section aria-label="Envío y recolección">
    <h3>Envío y recolección</h3>
    {carrierQuery.error ? <CommercialError error={carrierQuery.error} retry={carrierQuery.retry} /> : carrier?.selected && <div className="admin-panel">
      <h4>{carrier.carrier} · {carrier.service}</h4>
      {!carrier.available && <p className="notice">Configura el proveedor de paquetería para operar este servicio.</p>}
      {carrier.rate_expired && !carrier.status && <p className="notice">La tarifa venció o el origen cambió. Cotiza y selecciona un servicio nuevo.</p>}
      {carrier.status === 'financial_hold' && <p className="notice">La paquetería registró un envío. Revisa la incidencia financiera antes de continuar.</p>}
      {carrier.available && <>
        {eligible && !carrier.status && !carrier.rate_expired && <button className="button secondary" disabled={update.busy} onClick={() => void update.submit({
          action: 'carrier_create', reference: order.reference }, result => {
          const status = (result as { status?: string }).status;
          if (status === 'rejected') return 'La solicitud fue rechazada antes de crear el envío.';
          if (status === 'financial_hold') return 'La paquetería aceptó la solicitud y el envío quedó en revisión financiera.';
          return 'Envío registrado. Consulta si la guía ya está disponible.';
        })}>Crear envío de paquetería</button>}
        {carrier.rejection && <div><p>El transportista no aceptó la creación. Conserva el intento en el historial y vuelve a cotizar.</p>
          {eligible && rejectedOperation && <button className="button secondary" disabled={update.busy} onClick={() => void update.submit({
            action: 'carrier_release', reference: order.reference, rejectedOperation },
          'Intento archivado. Cotiza de nuevo para preparar otro envío.')}>Archivar intento rechazado</button>}
        </div>}
        {!carrier.rejection && ['requested', 'review', 'financial_hold'].includes(carrier.status ?? '') && <form className="commerce-filter" onSubmit={reconcile}>
          <p>Verifica el envío en el proveedor y captura su identificador para conciliar.</p>
          <div><label htmlFor="provider-shipment-id">Identificador de envío</label><input id="provider-shipment-id" name="provider_id"
            defaultValue={carrier.provider_id ?? ''} required maxLength={36} /></div>
          <button className="button secondary" disabled={update.busy}>Consultar y conciliar envío</button>
        </form>}
        {carrier.status === 'recorded' && <div className="shop-actions">
          <button className="button secondary" disabled={update.busy} onClick={() => void update.submit({ action: 'carrier_refresh', reference: order.reference }, 'Consulta de paquetería completada.')}>Actualizar seguimiento</button>
          {order.payment === 'approved' && !order.exception && !blocked && carrier.label_available && <button className="button secondary" disabled={labelBusy}
            onClick={() => void download()}>{labelBusy ? 'Descargando…' : 'Descargar guía PDF'}</button>}
        </div>}
      </>}
      {labelError && <p role="alert" className="admin-error">{labelError}</p>}
    </div>}
    {carrier?.available && !carrier.status && !shipment && !blocked && !order.exception && order.payment === 'approved'
      && order.delivery_method === 'manual' && ['preparing', 'ready_for_dispatch'].includes(order.fulfillment) && <details className="admin-panel">
      <summary>Cotizar paquetería con el paquete verificado</summary>
      <form className="commerce-filter" onSubmit={quote}>
        {dimensions.map(([key, title, max]) => <div key={key}><label htmlFor={'carrier-' + key}>{title}</label>
          <input id={'carrier-' + key} name={key} type="number" min={1} max={max} required /></div>)}
        <div><label htmlFor="carrier-consignment">Clave de Carta Porte</label><input id="carrier-consignment" name="consignment_note" inputMode="numeric" pattern="[0-9]{8}" maxLength={8} required /></div>
        <div><label htmlFor="carrier-package">Clave de empaque</label><input id="carrier-package" name="package_type" pattern="[A-Z0-9]{1,8}" maxLength={8} required /></div>
        <button className="button secondary" disabled={update.busy}>Consultar servicios</button>
      </form>
      {choices.length > 0 && <form className="commerce-filter" onSubmit={selectRate}>
        <div><label htmlFor="carrier-rate">Servicio y costo operativo</label><select id="carrier-rate" value={rate} onChange={event => setRate(event.target.value)} required>
          <option value="">Selecciona un servicio</option>{choices.map(choice => <option key={choice.id} value={choice.id}>
            {choice.name} · {choice.service} · {mxn(choice.cents)}{choice.days == null ? '' : ' · ' + choice.days + ' días estimados'}</option>)}
        </select></div>
        <button className="button secondary" disabled={update.busy || !rate}>Confirmar servicio</button>
      </form>}
    </details>}
    {query.error ? <CommercialError error={query.error} retry={query.retry} /> : shipment === undefined ? <p role="status">Consultando la entrega…</p> : <>
      {shipment ? <dl className="commerce-data">
        <div><dt>Estado</dt><dd>{shippingLabels[shipment.status] ?? 'En revisión'}</dd></div>
        {shipment.carrier && <div><dt>Paquetería y guía</dt><dd>{shipment.carrier} · {shipment.tracking_number}</dd></div>}
        {shipment.dispatched_at && <div><dt>Despacho</dt><dd>{displayDate(shipment.dispatched_at)}</dd></div>}
        {shipment.delivered_at && <div><dt>Entrega</dt><dd>{displayDate(shipment.delivered_at)}</dd></div>}
      </dl> : <p>Sin movimiento de entrega registrado.</p>}
      {selected && <form className="admin-panel commerce-filter" onSubmit={submit}>
        <div><label htmlFor="shipping-action">Acción de entrega</label><select id="shipping-action" value={selected} onChange={event => setAction(event.target.value)}>
          {options.map(option => <option key={option} value={option}>{labels[option]}</option>)}
        </select></div>
        {selected === 'register' && <>
          <div><label htmlFor="shipping-carrier">Paquetería (opcional)</label><input id="shipping-carrier" name="carrier" maxLength={80} /></div>
          <div><label htmlFor="shipping-tracking">Número de guía (opcional)</label><input id="shipping-tracking" name="tracking" maxLength={80} /></div>
          <fieldset><legend>Medidas del paquete (opcional)</legend>
            {dimensions.map(([key, title, max]) =>
              <div key={key}><label htmlFor={'shipping-' + key}>{title}</label><input id={'shipping-' + key} name={key} type="number" min={1} max={max} /></div>)}
          </fieldset>
        </>}
        <button className="button secondary" type="submit" disabled={update.busy}>{update.busy ? 'Registrando…' : 'Registrar entrega'}</button>
      </form>}
    </>}
    <WriteMessages {...update} />
  </section>;
}
