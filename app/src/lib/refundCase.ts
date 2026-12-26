import type { AdminRefundCaseItem, RefundCaseReason } from '@destrabe/shared';
import { formatCop, formatShortDay } from './format';
import { serverNow } from './serverClock';
import { REFUND_REASON, type REFUND_STATUS } from './status';

type Deadline = Pick<AdminRefundCaseItem, 'status' | 'dueDate'>;

const COLOMBIA_UTC_OFFSET_MS = 5 * 3_600_000;

export const REFUND_REASON_SHORT: Record<RefundCaseReason, string> = {
  OPERATOR_CANCELLED: 'El operador canceló',
  CLIENT_CANCELLED: 'El cliente canceló',
  OPERATOR_NO_SHOW: 'No llegó',
  LATE: 'Pago tardío',
  DUPLICATE: 'Pago doble',
  AMOUNT_MISMATCH: 'Valor distinto',
  SERVICE_CHANGED: 'El servicio cambió',
};

export const REFUND_REASON_DETAIL: Record<RefundCaseReason, string> = {
  ...REFUND_REASON,
  CLIENT_CANCELLED: 'El cliente canceló en los primeros 5 minutos',
};

export function caseNumber(id: string): string {
  return `#${id.slice(-6)}`;
}

export function isOverdue(
  { status, dueDate }: Deadline,
  now: number = serverNow(),
): boolean {
  const today = new Date(now - COLOMBIA_UTC_OFFSET_MS)
    .toISOString()
    .slice(0, 10);
  return status === 'PENDING' && today > dueDate;
}

export function refundBadge(
  item: Deadline,
  now?: number,
): keyof typeof REFUND_STATUS {
  return isOverdue(item, now) ? 'OVERDUE' : item.status;
}

export function refundAmount({
  amount,
  currency,
}: Pick<AdminRefundCaseItem, 'amount' | 'currency'>): string {
  const pesos = formatCop(amount);
  return currency === 'COP' ? pesos : `${pesos.replace('$', '')} ${currency}`;
}

export function onDay(value: string): string {
  const day = formatShortDay(value);
  return day === 'hoy' ? day : `el ${day}`;
}
