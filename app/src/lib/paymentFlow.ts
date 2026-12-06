import type { FeatureFlag } from '@destrabe/shared';

/** Importe en pesos COP enteros con punto de miles: `50000` → `$ 50.000`. */
export function formatCop(amount: number): string {
  const rounded = Math.round(Math.abs(amount));
  const digits = String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${amount < 0 && rounded > 0 ? '-' : ''}$ ${digits}`;
}

interface ServiceWithPayment {
  id: string;
  status: string;
  payment?: { id: string; status: string } | null;
}

/** Destino de la pantalla de pago, o null si el servicio no se puede pagar. */
export function paymentTarget(
  service: ServiceWithPayment,
): { serviceId: string; paymentId: string } | null {
  if (service.status !== 'ACTIVE' || service.payment?.status !== 'PENDING') {
    return null;
  }
  return { serviceId: service.id, paymentId: service.payment.id };
}

/** Los botones de simulación solo existen con el flag y un pago pendiente. */
export function canSimulatePayment(
  features: readonly FeatureFlag[],
  paymentStatus: string,
): boolean {
  return features.includes('pagoSimulado') && paymentStatus === 'PENDING';
}

/** El operador solo completa el servicio con el pago confirmado. */
export function canCompleteService(
  payment: { status: string } | null | undefined,
): boolean {
  return payment?.status === 'CONFIRMED';
}
