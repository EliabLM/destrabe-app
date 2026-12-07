import { api } from './api';

export interface InitPaymentResponse {
  gatewayPaymentId: string;
  redirectUrl?: string;
}

export type SimulatedResult = 'approved' | 'rejected';

/**
 * Initiate payment for a service.
 * POST /payments/:id/init
 */
export async function initPayment(
  paymentId: string,
): Promise<InitPaymentResponse> {
  const res = await api.post<InitPaymentResponse>(
    `/payments/${paymentId}/init`,
  );
  return res.data;
}

/**
 * Pago simulado de la demo (flag pagoSimulado, pasarela stub).
 * POST /payments/:id/simulate
 */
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
