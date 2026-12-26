import type {
  CancellationPreview,
  ListRefundCasesResponse,
  NoShowPreview,
  RefundOutcome,
} from '@destrabe/shared';
import { api } from './api';
import { errorCode } from './userMessage';

export async function getCancellation(
  serviceId: string,
): Promise<CancellationPreview> {
  const res = await api.get<CancellationPreview>(
    `/services/${serviceId}/cancellation`,
  );
  return res.data;
}

export async function cancelPaidService(
  serviceId: string,
  expectedRefund: RefundOutcome,
): Promise<void> {
  await api.post(`/services/${serviceId}/cancel`, { expectedRefund });
}

export function changedRefund(err: unknown): CancellationPreview | null {
  if (errorCode(err) !== 'REFUND_CHANGED') return null;
  const { refund, refundAmount, refundableUntil } = (
    err as { response: { data: CancellationPreview } }
  ).response.data;
  return { refund, refundAmount, refundableUntil };
}

export async function getNoShow(serviceId: string): Promise<NoShowPreview> {
  const res = await api.get<NoShowPreview>(`/services/${serviceId}/no-show`);
  return res.data;
}

export async function reportNoShow(serviceId: string): Promise<void> {
  await api.post(`/services/${serviceId}/no-show`);
}

export async function listRefundCases(
  cursor?: string,
): Promise<ListRefundCasesResponse> {
  const res = await api.get<ListRefundCasesResponse>('/api/me/refund-cases', {
    params: cursor ? { cursor } : {},
  });
  return res.data;
}
