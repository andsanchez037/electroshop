export type CommercialPayload = Record<string, string | number | null>;
export type CommercialRequest = <T>(payload: CommercialPayload, endpoint?: 'commercial-stock', signal?: AbortSignal) =>
  Promise<{ result: T; provider?: boolean }>;

export const payLabels: Record<string, string> = {
  pending: 'Pendiente', in_process: 'En proceso', approved: 'Aprobado', rejected: 'Rechazado', cancelled: 'Cancelado',
  refunded: 'Reembolsado', partially_refunded: 'Reembolso parcial', disputed: 'En disputa', charged_back: 'Contracargo', unknown: 'En revisión',
};
export const shipLabels: Record<string, string> = {
  awaiting_payment: 'En espera de pago', ready: 'Listo para preparar', preparing: 'En preparación', ready_for_dispatch: 'Listo para despacho',
  shipped: 'Enviado', delivered: 'Entregado', cancelled: 'Cancelado', manual_review: 'Revisión manual',
};

export interface OrderRow {
  reference: string; created_at: string; customer_name: string; payment_state: string; fulfillment_state: string; total_cents: number;
}
export interface StockRow {
  id: string; sku: string; name: string; active: boolean; physical: number; reserved: number; available: number; low_threshold: number;
}
export interface Movement {
  id: string; actor: string | null; physical_delta: number; reserved_delta: number; physical_after: number;
  reserved_after: number; reason: string; created_at: string; reference: string | null;
}
export interface PaymentException {
  reference: string; provider: string; provider_id: string; code: string; observed_at: string; resolved_at: string | null;
}
export interface VerifiedPayment {
  provider: string; provider_id: string; status: string; amount_cents: number; refunded_cents: number; currency: string;
  created_at: string; observed_at: string; reference?: string; exception_code?: string;
}
export interface PaymentAttempt {
  provider: string; state: string; preference_id: string | null; environment: string; created_at: string; updated_at: string;
}
export interface HistoryEntry {
  id: number; actor: string | null; action: string; created_at: string;
  detail: { request?: { note?: string; payment?: string }; before?: string; after?: string; status?: string; outcome?: string };
}
export interface AdminOrder {
  reference: string; created_at: string; expires_at: string; total_cents: number; subtotal_cents: number; delivery_cents: number;
  delivery_method: string; payment: string; fulfillment: string; exception: string | null; can_cancel: boolean;
  items: { sku: string; name: string; quantity: number; unit_cents: number }[];
  contact: { name: string; email: string; phone?: string };
  address: Record<string, string | null> | null;
  reservation: Record<string, number>; attempts: PaymentAttempt[]; payments: VerifiedPayment[]; history: HistoryEntry[];
}
export interface Overview {
  orders: number; verified: number; pending: number; ready: number; review: number; low: number;
  unavailable: number; gross: number; refunds: number; net: number | null;
}
