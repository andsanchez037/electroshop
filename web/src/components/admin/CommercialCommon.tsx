import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AdminAccessError } from '../../data/admin-source';
import { payLabels, type CommercialRequest, type CommercialPayload, type VerifiedPayment } from '../../data/admin-commerce';
import { formatCents } from '../../data/cart';

export interface WorkspaceProps { request: CommercialRequest; deny: () => void }
const dateTime = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
export const displayDate = (value: string) => dateTime.format(new Date(value));
export const mxn = (value: number) => formatCents(value) + ' MXN';

export function useCommercial<T>({ request, deny }: WorkspaceProps, payload: CommercialPayload | null) {
  const key = payload ? JSON.stringify(payload) : '';
  const [state, setState] = useState<{ key: string; result?: T; error?: string; provider?: boolean }>({ key: '' });
  const [sequence, setSequence] = useState(0);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    let active = true;
    const input = JSON.parse(key) as CommercialPayload;
    request<T>(input, undefined, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])).then(response => {
      if (active) setState({ key, ...response });
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof AdminAccessError) deny();
      else setState({ key, error: error instanceof Error ? error.message : 'No pudimos consultar el registro.' });
    });
    return () => { active = false; controller.abort(); };
  }, [key, request, sequence, deny]);
  return {
    ...(state.key === key ? state : { key }),
    retry: () => setSequence(value => value + 1),
  };
}

export function SaleTable({ columns, rows, label }: { columns: string[]; rows: { id: string | number; cells: ReactNode[] }[]; label: string }) {
  if (!rows.length) return <p className="notice">Sin registros para esta consulta.</p>;
  return <div className="operations-table">
    <table className="admin-table" role="table" aria-label={label}>
      <thead role="rowgroup"><tr role="row">{columns.map(column => <th key={column} scope="col" role="columnheader">{column}</th>)}</tr></thead>
      <tbody role="rowgroup">{rows.map(row => <tr key={row.id} role="row">{columns.map((column, index) =>
        <td key={column} role="cell" data-label={column}>{row.cells[index]}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

export function Pages({ offset, count, go }: { offset: number; count: number; go: (offset: number) => void }) {
  if (!offset && count <= 20) return null;
  return <nav className="shop-actions" aria-label="Páginas de resultados">
    <button className="button secondary" disabled={!offset} onClick={() => go(Math.max(0, offset - 20))}>Anterior</button>
    <span>Página {offset / 20 + 1}</span>
    <button className="button secondary" disabled={count <= 20 || offset >= 20000} onClick={() => go(offset + 20)}>Siguiente</button>
  </nav>;
}

export function CommercialError({ error, retry }: { error: string; retry: () => void }) {
  return <div className="admin-panel"><p className="admin-error" role="alert">{error}</p>
    <button className="button secondary" onClick={retry}>Reintentar consulta</button>
  </div>;
}

export function useAdminWrite({ request, deny }: WorkspaceProps, refresh: () => void) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const previous = useRef<{ payload: string; operation: string } | undefined>(undefined);
  const pending = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function submit(payload: CommercialPayload, success: string | ((result: unknown) => string), endpoint?: 'commercial-stock') {
    if (pending.current) return;
    pending.current = true;
    setBusy(true); setError(''); setNotice('');
    const signature = JSON.stringify(payload);
    const operation = previous.current?.payload === signature ? previous.current.operation : crypto.randomUUID();
    previous.current = { payload: signature, operation };
    try {
      const { result } = await request({ ...payload, operation }, endpoint);
      previous.current = undefined;
      if (alive.current) { refresh(); setNotice(typeof success === 'string' ? success : success(result)); }
    } catch (failure) {
      if (failure instanceof AdminAccessError) { if (alive.current) deny(); }
      else if (alive.current) setError(failure instanceof Error ? failure.message : 'La operación no se pudo completar.');
    } finally { pending.current = false; if (alive.current) setBusy(false); }
  }
  return { submit, busy, notice, error };
}

export function WriteMessages({ notice, error }: { notice: string; error: string }) {
  return <>{notice && <p role="status" className="notice">{notice}</p>}{error && <p role="alert" className="admin-error">{error}</p>}</>;
}

export function PaymentTable({ rows, select }: { rows: VerifiedPayment[]; select?: (ref: string) => void }) {
  return <SaleTable label="Pagos verificados" columns={['Pedido', 'Proveedor / ID', 'Estado', 'Monto', 'Reembolsado', 'Registrado', 'Verificado']}
    rows={rows.map(row => ({ id: row.provider + ':' + row.provider_id, cells: [
      row.reference && select ? <button className="text-button" onClick={() => select(row.reference!)}>{row.reference}</button> : row.reference ?? 'Pedido actual',
      row.provider + ' / ' + row.provider_id, payLabels[row.status] ?? row.status,
      mxn(row.amount_cents), mxn(row.refunded_cents), displayDate(row.created_at), displayDate(row.observed_at),
    ] }))} />;
}
