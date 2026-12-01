import { useState } from 'react';
import type { PaymentException } from '../../data/admin-commerce';
import { CommercialError, displayDate, Pages, SaleTable, useCommercial, type WorkspaceProps } from './CommercialCommon';

const explanations: Record<string, string> = {
  amount_mismatch: 'Importe distinto al total del pedido',
  currency_mismatch: 'Moneda distinta a MXN',
  reference_mismatch: 'Las referencias del pago y del pedido no coinciden',
  association_conflict: 'El pago ya está vinculado a otra preferencia u orden comercial',
  association_unverified: 'Vínculo con la orden comercial sin verificar',
  payment_data_invalid: 'Datos financieros incoherentes',
};

export default function PaymentExceptions({ request, deny, select }: WorkspaceProps & {
  select?: (reference: string) => void;
}) {
  const [offset, setOffset] = useState(0);
  const query = useCommercial<PaymentException[]>({ request, deny }, { action: 'exceptions', offset });
  return <section aria-label="Incidencias de pago">
    <h3>Incidencias de pago</h3>
    {query.error ? <CommercialError error={query.error} retry={query.retry} /> : query.result ? <>
      {query.result.length > 0 && <p>Compara la preferencia, el importe y la moneda en el panel del proveedor. Vuelve a verificar por ID de pago desde el detalle del pedido.</p>}
      <PaymentExceptionTable rows={query.result.slice(0, 20)} select={select} />
      <Pages offset={offset} count={query.result.length} go={setOffset} />
    </> : <p role="status">Consultando incidencias…</p>}
  </section>;
}

export function PaymentExceptionTable({ rows, select }: { rows: PaymentException[]; select?: (reference: string) => void }) {
  return <SaleTable label="Incidencias de pago" columns={['Pedido', 'Proveedor / ID', 'Motivo', 'Verificado', 'Estado']}
    rows={rows.map(item => ({
      id: [item.reference,item.provider,item.provider_id,item.code].join(':'),
      cells: [
        select ? <button className="text-button" onClick={() => select(item.reference)}>{item.reference}</button> : item.reference,
        item.provider + ' / ' + item.provider_id, explanations[item.code] ?? 'Validación pendiente',
        displayDate(item.observed_at), item.resolved_at ? 'Conciliada' : 'Por conciliar',
      ],
    }))} />;
}
