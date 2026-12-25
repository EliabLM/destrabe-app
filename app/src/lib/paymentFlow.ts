import type { FeatureFlag } from '@destrabe/shared';

interface ServiceWithPayment {
  id: string;
  status: string;
  payment?: { id: string; status: string } | null;
}

export function paymentTarget(
  service: ServiceWithPayment,
): { serviceId: string; paymentId: string } | null {
  if (
    service.status !== 'AWAITING_PAYMENT' ||
    service.payment?.status !== 'PENDING'
  ) {
    return null;
  }
  return { serviceId: service.id, paymentId: service.payment.id };
}

export function canSimulatePayment(
  features: readonly FeatureFlag[],
  paymentStatus: string,
): boolean {
  return features.includes('pagoSimulado') && paymentStatus === 'PENDING';
}

export function canCompleteService(
  payment: { status: string } | null | undefined,
): boolean {
  return payment?.status === 'CONFIRMED';
}
