import { useEffect, useId, useState, type ReactNode, type SubmitEvent } from 'react';
import {
  payLabels, shipLabels, type CommercialPayload, type OrderRow, type StockRow,
  type VerifiedPayment, type Overview, type Movement,
} from '../../data/admin-commerce';
import { CommercialError, displayDate, mxn, Pages, PaymentTable, SaleTable, useAdminWrite, useCommercial, WriteMessages, type WorkspaceProps } from './CommercialCommon';
import OrderDetail from './CommercialOrderDetail';
import PaymentExceptions from './PaymentExceptions';
import { shippingLabels } from '../../data/checkout-client';

export type Module = 'overview' | 'orders' | 'inventory' | 'payments' | 'customers' | 'shipments';
const shipmentLabels = { ...shippingLabels, ready: 'Listo', preparing: 'En preparación', ready_for_dispatch: 'Listo para despacho',
  requested: 'Solicitud en curso', review: 'Por conciliar', financial_hold: 'Revisión financiera' } as Record<string, string>;
function Filter({ module, submit }: { module: Module; submit: (values: CommercialPayload) => void }) {
  const id = useId();
  const customers = module === 'customers';
  const dates = module === 'overview' || module === 'orders' || module === 'payments';
  const states = module === 'orders' || module === 'payments';
  function apply(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    submit(Object.fromEntries(Object.entries(form).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && !!entry[1].trim())));
  }
  return <form className="admin-panel commerce-filter" onSubmit={apply}>
    {module !== 'overview' && <div><label htmlFor={id + 'query'}>{customers ? 'Correo o teléfono exacto' : module === 'inventory' ? 'SKU o producto' : module === 'payments' ? 'Referencia o ID del pago' : module === 'shipments' ? 'Referencia o número de guía' : 'Referencia o nombre'}</label>
      <input id={id + 'query'} name="filter" required={customers} maxLength={module === 'shipments' ? 80 : 254} autoComplete="off" /></div>}
    {dates && <><div><label htmlFor={id + 'start'}>Desde (UTC)</label><input id={id + 'start'} name="start" type="date" /></div>
      <div><label htmlFor={id + 'end'}>Hasta (UTC)</label><input id={id + 'end'} name="end" type="date" /></div></>}
    {states && <div><label htmlFor={id + 'payment'}>Estado de pago</label><select id={id + 'payment'} name="payment"><option value="">Todos</option>
      {Object.entries(payLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>}
    {module === 'orders' && <div><label htmlFor={id + 'ship'}>Cumplimiento</label><select id={id + 'ship'} name="fulfillment"><option value="">Todos</option>
      {Object.entries(shipLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>}
    {module === 'shipments' && <div><label htmlFor={id + 'ship'}>Estado de entrega</label><select id={id + 'ship'} name="shipment_state"><option value="">Todos</option>
      {Object.entries(shipmentLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>}
    {states && <div><label htmlFor={id + 'sort'}>Orden</label><select id={id + 'sort'} name="sort">
      <option value="recent">Más recientes</option><option value="oldest">Más antiguos</option></select></div>}
    <button className="button secondary" type="submit">{customers ? 'Buscar cliente' : 'Aplicar filtros'}</button>
  </form>;
}

function OverviewView({ overview, provider }: { overview: Overview; provider?: boolean }) {
  const metrics: [string, ReactNode][] = [
    ['Pedidos recibidos', overview.orders], ['Pagos verificados', overview.verified], ['Pedidos pendientes de pago', overview.pending],
    ['Listos para preparar', overview.ready], ['Pedidos en revisión', overview.review], ['Stock bajo hoy', overview.low],
    ['Sin stock hoy', overview.unavailable], ['Bruto verificado', mxn(overview.gross)], ['Reembolsos registrados', mxn(overview.refunds)],
    ['Neto verificable', overview.net === null ? 'Pendiente de conciliación' : mxn(overview.net)],
  ];
  return <>
    {!overview.orders && !overview.verified && <p className="notice">Sin actividad comercial en el periodo seleccionado.</p>}
    <dl className="commerce-metrics">{metrics.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    <p className="shop-fine-print">Importes de pagos registrados en el periodo. El neto verificable excluye comisiones y desembolsos del proveedor.</p>
    <p>Proveedor de conciliación {provider ? 'configurado' : 'sin configurar'}.</p>
  </>;
}

function InventoryDetails({ stock, close, update, ...props }: WorkspaceProps & { stock: StockRow; close: () => void; update: () => void }) {
  const [offset, setOffset] = useState(0);
  const [count, setCount] = useState(stock);
  const log = useCommercial<Movement[]>(props, { action: 'movements', product: stock.id, offset });
  const change = useAdminWrite(props, () => { log.retry(); update(); });
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const threshold = String(form.get('threshold') ?? '').trim();
    await change.submit({ product: stock.id, delta: Number(form.get('delta')), threshold: threshold ? Number(threshold) : null,
      reason: String(form.get('reason')) }, 'Ajuste guardado.', 'commercial-stock');
  }
  useEffect(() => { setCount(stock); }, [stock]);
  return <section aria-label="Detalle de inventario" className="commerce-detail">
    <div className="shop-actions"><h3>{count.sku} · {count.name}</h3><button className="button secondary" onClick={close}>Cerrar inventario</button></div>
    <p>{count.physical} físicas · {count.reserved} reservadas · {count.available} disponibles · Umbral {count.low_threshold}</p>
    <form className="admin-panel commerce-filter" onSubmit={submit}>
      <div><label htmlFor="stock-delta">Ajuste físico</label><input id="stock-delta" name="delta" type="number" defaultValue="0" step="1" min="-1000000" max="1000000" required /></div>
      <div><label htmlFor="stock-threshold">Nuevo umbral (opcional)</label><input id="stock-threshold" name="threshold" type="number" step="1" min="0" max="1000000" /></div>
      <div><label htmlFor="stock-reason">Motivo del ajuste</label><input id="stock-reason" name="reason" required maxLength={200} /></div>
      <button className="button" disabled={change.busy} type="submit">Guardar ajuste</button>
    </form>
    <WriteMessages {...change} />
    <h3>Movimientos de inventario</h3>
    {log.error ? <CommercialError error={log.error} retry={log.retry} /> : log.result ? <>
      <SaleTable label="Movimientos de inventario" columns={['Fecha', 'Motivo', 'Delta físico', 'Delta reserva', 'Saldo físico', 'Responsable']}
        rows={log.result.slice(0, 20).map(item => ({ id: item.id, cells: [displayDate(item.created_at), item.reason,
          item.physical_delta, item.reserved_delta, item.physical_after, item.actor ?? 'Sistema'] }))} />
      <Pages offset={offset} count={log.result.length} go={setOffset} />
    </> : <p role="status">Cargando movimientos…</p>}
  </section>;
}

interface ShipmentRow { reference: string; delivery_method: string; fulfillment_state: string; shipment_status: string | null; tracking_number: string | null; carrier: string | null }
type Result = Overview | OrderRow[] | StockRow[] | VerifiedPayment[] | ShipmentRow[];
export default function CommercialWorkspace({ module, ...props }: WorkspaceProps & { module: Module }) {
  const [filters, setFilters] = useState<CommercialPayload>({});
  const [offset, setOffset] = useState(0);
  const [reference, setReference] = useState('');
  const [chosen, setChosen] = useState<StockRow>();
  const query = useCommercial<Result>(props, module === 'customers' && !filters.filter ? null : { ...filters, action: module, offset });
  const inventory = module === 'inventory' ? query.result as StockRow[] | undefined : undefined;
  const selected = chosen ? inventory?.find(item => item.id === chosen.id) ?? chosen : undefined;
  const title: Record<Module, string> = { overview: 'Resumen comercial', orders: 'Pedidos', inventory: 'Inventario físico', payments: 'Pagos', customers: 'Clientes', shipments: 'Envíos y recolección' };
  const paged = Array.isArray(query.result) ? query.result : [];
  return <section className="commerce-workspace" aria-label={title[module]}>
    <h2>{title[module]}</h2>
    {reference ? <OrderDetail key={reference} {...props} reference={reference} close={() => { setReference(''); query.retry(); }} /> : <>
      <Filter module={module} submit={next => { setFilters(next); setOffset(0); setChosen(undefined); }} />
      {query.error ? <CommercialError error={query.error} retry={query.retry} /> : query.result ? <>
        {module === 'overview' && <OverviewView overview={query.result as Overview} provider={query.provider} />}
        {(module === 'orders' || module === 'customers') && <SaleTable label="Pedidos comerciales"
          columns={['Referencia', 'Fecha', 'Cliente', 'Pago', 'Cumplimiento', 'Total']}
          rows={(paged as OrderRow[]).slice(0, 20).map(item => ({ id: item.reference, cells: [
            <button className="text-button" onClick={() => setReference(item.reference)}>{item.reference}</button>,
            displayDate(item.created_at), item.customer_name, payLabels[item.payment_state], shipLabels[item.fulfillment_state], mxn(item.total_cents),
          ] }))} />}
        {module === 'payments' && <>
          {Boolean((paged as VerifiedPayment[]).some(item => item.exception_code)) && <p className="notice">Hay pagos con incidencias. Abre el pedido para revisar sus intentos.</p>}
          {!query.provider && <p className="notice">El proveedor externo no está configurado para conciliar.</p>}
          <PaymentTable rows={(paged as VerifiedPayment[]).slice(0, 20)} select={setReference} />
          <PaymentExceptions {...props} select={setReference} />
        </>}
        {module === 'shipments' && <SaleTable label="Envíos y recolección" columns={['Pedido', 'Método', 'Estado', 'Paquetería', 'Guía']}
          rows={(paged as ShipmentRow[]).slice(0, 20).map(item => ({ id: item.reference, cells: [
            <button className="text-button" onClick={() => setReference(item.reference)}>{item.reference}</button>,
            item.delivery_method === 'pickup' ? 'Recolección local' : 'Entrega a domicilio',
            shipmentLabels[item.shipment_status ?? item.fulfillment_state] ?? shipLabels[item.fulfillment_state], item.carrier ?? '—', item.tracking_number ?? '—',
          ] }))} />}
        {inventory && <SaleTable label="Inventario físico" columns={['Producto', 'Físico', 'Reservado', 'Disponible', 'Umbral', 'Disponibilidad']}
          rows={inventory.slice(0, 20).map(item => ({ id: item.id, cells: [
            <button className="text-button" onClick={() => setChosen(item)}>{item.sku} · {item.name}</button>,
            item.physical, item.reserved, item.available, item.low_threshold,
            !item.active ? 'Inactivo' : item.available === 0 ? 'Sin stock' : item.available <= item.low_threshold ? 'Stock bajo' : 'Disponible',
          ] }))} />}
        {Array.isArray(query.result) && <Pages offset={offset} count={paged.length} go={setOffset} />}
      </> : module === 'customers' && !filters.filter ? <p>Busca el correo o teléfono ya registrado en un pedido.</p> : <p role="status">Consultando registros…</p>}
      {selected && <InventoryDetails key={selected.id} {...props} stock={selected} close={() => setChosen(undefined)} update={query.retry} />}
    </>}
  </section>;
}
