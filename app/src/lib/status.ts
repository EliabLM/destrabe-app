export type StatusVariant =
  'warning' | 'info' | 'success' | 'neutral' | 'danger';

export interface StatusStyle {
  label: string;
  variant: StatusVariant;
}

export const SERVICE_STATUS = {
  PENDING: { label: 'Pendiente', variant: 'warning' },
  QUOTED: { label: 'Cotizado', variant: 'info' },
  AWAITING_PAYMENT: { label: 'Por confirmar', variant: 'warning' },
  ACTIVE: { label: 'Activo', variant: 'success' },
  COMPLETED: { label: 'Completado', variant: 'neutral' },
  CANCELLED: { label: 'Cancelado', variant: 'danger' },
} as const satisfies Record<string, StatusStyle>;

export const PAYMENT_STATUS = {
  PENDING: { label: 'Pago pendiente', variant: 'warning' },
  CONFIRMED: { label: 'Pago confirmado', variant: 'success' },
  FAILED: { label: 'Pago rechazado', variant: 'danger' },
  CANCELLED: { label: 'Pago cancelado', variant: 'neutral' },
  REFUNDED: { label: 'Pago reembolsado', variant: 'neutral' },
} as const satisfies Record<string, StatusStyle>;

export function statusStyle(
  kind: 'service' | 'payment',
  status: string,
): StatusStyle {
  const map: Record<string, StatusStyle> =
    kind === 'payment' ? PAYMENT_STATUS : SERVICE_STATUS;
  return map[status] ?? { label: status, variant: 'neutral' };
}

export function paymentLabel(status: string): string {
  return statusStyle('payment', status).label;
}

export function serviceTypeLabel(type: string): string {
  return type === 'BREAKDOWN' ? 'Avería' : 'Traslado';
}
