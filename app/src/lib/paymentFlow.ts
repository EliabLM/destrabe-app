import type { FeatureFlag } from '@destrabe/shared';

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
