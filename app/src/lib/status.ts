import type { RefundCaseReason } from '@destrabe/shared';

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

export const REFUND_STATUS = {
  PENDING: { label: 'Devolución pendiente', variant: 'warning' },
  OVERDUE: { label: 'Pasó el plazo', variant: 'danger' },
  DONE: { label: 'Devuelta', variant: 'success' },
} as const satisfies Record<string, StatusStyle>;

export const REFUND_REASON: Record<RefundCaseReason, string> = {
  OPERATOR_CANCELLED: 'El operador canceló',
  CLIENT_CANCELLED: 'Usted canceló en los primeros 5 minutos',
  OPERATOR_NO_SHOW: 'El operador no llegó',
  LATE: 'Pago que llegó después del plazo',
  DUPLICATE: 'Pago hecho dos veces',
  AMOUNT_MISMATCH: 'Pago por un valor distinto',
  SERVICE_CHANGED: 'Pago que llegó cuando el servicio ya había cambiado',
};

const RESERVE_REASONS: RefundCaseReason[] = [
  'OPERATOR_CANCELLED',
  'CLIENT_CANCELLED',
  'OPERATOR_NO_SHOW',
];

export function isReserveRefund(reason: RefundCaseReason): boolean {
  return RESERVE_REASONS.includes(reason);
}

export type StatusKind = 'service' | 'payment' | 'refund';

const STATUS: Record<StatusKind, Record<string, StatusStyle>> = {
  service: SERVICE_STATUS,
  payment: PAYMENT_STATUS,
  refund: REFUND_STATUS,
};

export function statusStyle(kind: StatusKind, status: string): StatusStyle {
  return STATUS[kind][status] ?? { label: status, variant: 'neutral' };
}

export function paymentLabel(status: string): string {
  return statusStyle('payment', status).label;
}

export function serviceTypeLabel(type: string): string {
  return type === 'BREAKDOWN' ? 'Avería' : 'Traslado';
}
