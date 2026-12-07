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
  // El backend lo define y el Design no: neutro, como un pago cerrado.
  REFUNDED: { label: 'Pago reembolsado', variant: 'neutral' },
} as const satisfies Record<string, StatusStyle>;

/** Etiqueta del pago; un estado que la app no conoce se muestra tal cual. */
export function paymentLabel(status: string): string {
  return (
    (PAYMENT_STATUS as Record<string, StatusStyle>)[status]?.label ?? status
  );
}
