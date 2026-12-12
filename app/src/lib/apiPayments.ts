import { api } from './api';

export interface InitPaymentResponse {
  gatewayPaymentId: string;
  redirectUrl?: string;
}

export async function retryPayment(
  paymentId: string,
): Promise<{ id: string; status: string }> {
  const res = await api.post<{ id: string; status: string }>(
    `/payments/${paymentId}/retry`,
  );
  return res.data;
}

export type SimulatedResult = 'approved' | 'rejected';

export async function initPayment(
  paymentId: string,
): Promise<InitPaymentResponse> {
  const res = await api.post<InitPaymentResponse>(
    `/payments/${paymentId}/init`,
  );
  return res.data;
}

export async function simulatePayment(
  paymentId: string,
  result: SimulatedResult,
): Promise<{ id: string; status: string }> {
  const res = await api.post<{ id: string; status: string }>(
    `/payments/${paymentId}/simulate`,
    { result },
  );
  return res.data;
}
