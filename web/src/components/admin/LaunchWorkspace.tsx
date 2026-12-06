import { useState, type SubmitEvent } from 'react';
import { CommercialError, displayDate, Pages, SaleTable, useAdminWrite, useCommercial, WriteMessages, type WorkspaceProps } from './CommercialCommon';

const readinessLabels: Record<string, string> = { catalog: 'Catálogo verificado', prices: 'Precios comerciales', inventory: 'Inventario verificado', photos: 'Fotografías',
  payment: 'Mercado Pago', shipping: 'Entrega y paquetería', notifications: 'Notificaciones', identity: 'Identidad comercial', support: 'Atención al cliente',
  policies: 'Políticas comerciales', privacy: 'Aviso de privacidad', domain: 'Origen y dominio', operations: 'Operación y retención' };
const requestTypes: Record<string, string> = { access: 'Acceso', rectification: 'Rectificación', cancellation: 'Cancelación de datos', opposition: 'Oposición', retention: 'Revisión de retención' };
const states: Record<string, string> = { received: 'Recibida', identity_verified: 'Identidad verificada', completed: 'Atendida', rejected: 'Rechazada' };
type Check = { key: string; configured: boolean; local: boolean; external: boolean; count?: number };
type Readiness = { checks: Check[]; reference: number; checkoutEnabled: boolean; retentionConfigured: boolean };
type Privacy = { id: string; reference: string; kind: string; status: string; outcome: string | null; received_at: string };

function PrivacyRequests(props: WorkspaceProps & { retention: boolean }) {
  const [reference, setReference] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const query = useCommercial<Privacy[]>(props, { action: 'privacy_list', reference, offset });
  const update = useAdminWrite(props, query.retry);
  const request = query.result?.find(row => row.id === selected);
  function find(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setReference(String(data.get('filter')).trim().toUpperCase());
    setSelected('');
    setOffset(0);
  }
  async function receive(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await update.submit({ action: 'privacy_receive', reference: String(data.get('reference')).trim().toUpperCase(), kind: String(data.get('kind')) }, 'Solicitud registrada.');
  }
  return <section aria-label="Solicitudes de privacidad" className="commerce-workspace">
    <h3>Solicitudes de privacidad</h3>
    <form className="admin-panel commerce-filter" onSubmit={receive}>
      <div><label htmlFor="privacy-reference">Pedido de la solicitud</label><input id="privacy-reference" name="reference" required maxLength={19} /></div>
      <div><label htmlFor="privacy-kind">Tipo de solicitud</label><select id="privacy-kind" name="kind">{Object.entries(requestTypes).map(([key, name]) =>
        <option key={key} value={key}>{name}</option>)}</select></div>
      <button className="button secondary" disabled={update.busy}>Registrar solicitud</button>
    </form>
    <form className="commerce-filter" onSubmit={find}>
      <div><label htmlFor="privacy-search">Filtrar por referencia</label><input id="privacy-search" name="filter" maxLength={19} autoComplete="off" /></div>
      <button className="button secondary">Buscar solicitudes</button>
    </form>
    {query.error ? <CommercialError error={query.error} retry={query.retry} /> : query.result ? <>
      <SaleTable label="Solicitudes de privacidad" columns={['Pedido', 'Tipo', 'Estado', 'Fecha']} rows={query.result.slice(0, 20).map(row => ({ id: row.id,
        cells: [<button className="text-button" onClick={() => { setSelected(row.id); setReviewed(false); }}>{row.reference}</button>,
          requestTypes[row.kind], states[row.status], displayDate(row.received_at)] }))} />
      <Pages offset={offset} count={query.result.length} go={index => { setOffset(index); setSelected(''); }} />
    </> : <p role="status">Consultando solicitudes…</p>}
    {request && <div className="admin-panel">
      <h4>{requestTypes[request.kind]} · {request.reference}</h4>
      <p>{states[request.status]}{request.outcome === 'contact_erased' ? ' · Datos de contacto retirados' : ''}</p>
      <div className="shop-actions">
        {request.status === 'received' && <button className="button secondary" disabled={update.busy} onClick={() => void update.submit({ action: 'privacy_verify',
          id: request.id }, 'Identidad verificada por el operador.')}>Confirmar identidad verificada</button>}
        {['received', 'identity_verified'].includes(request.status) && <button className="button secondary" disabled={update.busy} onClick={() => void update.submit({ action: 'privacy_decline',
          id: request.id }, 'Resultado de la solicitud registrado.')}>Registrar rechazo</button>}
        {request.status === 'identity_verified' && <>
          <button className="button secondary" disabled={update.busy} onClick={() => void update.submit({ action: 'privacy_resolve', id: request.id }, 'Atención registrada.')}>Registrar respuesta al titular</button>
          {request.kind === 'opposition' && <button className="button secondary" disabled={update.busy} onClick={() => void update.submit({ action: 'privacy_revoke_optional',
            id: request.id }, 'Permisos opcionales retirados.')}>Revocar permisos opcionales</button>}
        </>}
      </div>
      {props.retention && request.status === 'identity_verified' && ['cancellation', 'retention'].includes(request.kind) && <div>
        <label><input type="checkbox" checked={reviewed} onChange={event => setReviewed(event.target.checked)} /> Confirmé que procede el retiro de datos de contacto y domicilio.</label>
        <button className="button secondary" disabled={update.busy || !reviewed} onClick={() => void update.submit({ action: 'privacy_erase', id: request.id, reviewed: 'yes' },
          'Datos de contacto y domicilio retirados.')}>Retirar datos del pedido</button>
      </div>}
    </div>}
    <WriteMessages {...update} />
  </section>;
}

export default function LaunchWorkspace(props: WorkspaceProps) {
  const readiness = useCommercial<Readiness>(props, { action: 'launch_readiness' });
  return <section className="commerce-workspace" aria-label="Preparación para lanzamiento">
    <h2>Preparación para lanzamiento</h2>
    {readiness.error ? <CommercialError error={readiness.error} retry={readiness.retry} /> : readiness.result ? <>
      <p className="notice">{readiness.result.checkoutEnabled ? 'Checkout comercial habilitado para este entorno.' : 'Checkout comercial deshabilitado.'}</p>
      <SaleTable label="Estado de preparación" columns={['Área', 'Configuración', 'Prueba local registrada', 'Verificación externa']} rows={readiness.result.checks.map(item => ({
        id: item.key, cells: [readinessLabels[item.key], (item.configured ? 'Configurada' : 'Pendiente') + (item.count === undefined ? '' : ' · ' + item.count),
          item.local ? 'Registrada' : 'Sin evidencia', item.external ? 'Verificada' : 'Pendiente'],
      }))} />
      <PrivacyRequests {...props} retention={readiness.result.retentionConfigured} />
    </> : <p role="status">Consultando criterios de preparación…</p>}
  </section>;
}
