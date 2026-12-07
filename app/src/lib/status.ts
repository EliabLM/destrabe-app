// Etiqueta y color de cada estado (#130). Todas las pantallas leen de aquí.

/** Colores semánticos del tema (`bg-<variant>`, `text-<variant>-foreground`). */
export type StatusVariant =
  'warning' | 'info' | 'success' | 'neutral' | 'danger';

export interface StatusStyle {
  label: string;
  variant: StatusVariant;
}

export const SERVICE_STATUS = {
  PENDING: { label: 'Pendiente', variant: 'warning' },
  QUOTED: { label: 'Cotizado', variant: 'info' },
  ACTIVE: { label: 'Activo', variant: 'success' },
  COMPLETED: { label: 'Completado', variant: 'neutral' },
  CANCELLED: { label: 'Cancelado', variant: 'danger' },
} as const satisfies Record<string, StatusStyle>;

export const PAYMENT_STATUS = {
  PENDING: { label: 'Pago pendiente', variant: 'warning' },
  CONFIRMED: { label: 'Pago confirmado', variant: 'success' },
  FAILED: { label: 'Pago rechazado', variant: 'danger' },
  CANCELLED: { label: 'Pago cancelado', variant: 'neutral' },
  // Neutro, como un pago cerrado (confirmado por Diseño).
  REFUNDED: { label: 'Pago reembolsado', variant: 'neutral' },
} as const satisfies Record<string, StatusStyle>;

/** Un estado que la app no conoce se muestra tal cual, en neutro. */
export function statusStyle(
  kind: 'service' | 'payment',
  status: string,
): StatusStyle {
  const map: Record<string, StatusStyle> =
    kind === 'payment' ? PAYMENT_STATUS : SERVICE_STATUS;
  return map[status] ?? { label: status, variant: 'neutral' };
}

/** Etiqueta del pago. */
export function paymentLabel(status: string): string {
  return statusStyle('payment', status).label;
}

/** Nombre en pantalla del tipo de servicio; en el código sigue siendo TRANSFER. */
export function serviceTypeLabel(type: string): string {
  return type === 'BREAKDOWN' ? 'Avería' : 'Traslado';
}
