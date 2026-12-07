import { quoteEstimateSchema, type QuoteEstimate } from '@destrabe/shared';
import { api } from './api';

export interface QuoteItem {
  id: string;
  amount: number;
  estimatedMinutes: number | null;
  note: string | null;
  operator?: {
    truckType: string;
    licensePlate: string;
    rating: number | null;
  };
  createdAt?: string;
}

export interface CreateQuoteInput {
  amount: number;
  estimatedMinutes?: number;
  note?: string;
}

export interface CreateQuoteResponse {
  id: string;
  amount: number;
  estimatedMinutes: number | null;
  note: string | null;
}

/**
 * List quotes for a service (client: all; operator: own).
 * GET /services/:id/quotes
 */
export async function listQuotes(serviceId: string): Promise<QuoteItem[]> {
  const res = await api.get<QuoteItem[]>(`/services/${serviceId}/quotes`);
  return res.data;
}

/**
 * Create a quote (operator).
 * POST /services/:id/quotes
 */
export async function createQuote(
  serviceId: string,
  data: CreateQuoteInput,
): Promise<CreateQuoteResponse & { replaced: boolean }> {
  const res = await api.post<CreateQuoteResponse>(
    `/services/${serviceId}/quotes`,
    data,
  );
  // 200 = reemplazó una cotización anterior; 201 = cotización nueva.
  return { ...res.data, replaced: res.status === 200 };
}

/**
 * Lo que recibe el operador por un importe, calculado por el backend (#137).
 * GET /quotes/estimate?amount=…
 */
export async function estimateQuote(amount: number): Promise<QuoteEstimate> {
  const res = await api.get('/quotes/estimate', { params: { amount } });
  return quoteEstimateSchema.parse(res.data);
}

/**
 * Accept a quote (client).
 * POST /quotes/:id/accept
 * NOTE: Backend endpoint is /quotes/:id/accept, NOT /services/:id/quotes/:qid/accept.
 * Mapping per design D11.
 * #62: `expectedAmount` es el importe que el cliente vio; si el operador lo
 * cambió, el backend responde 409 QUOTE_CHANGED (ver `quoteChangedAmount`).
 */
export async function acceptQuote(
  quoteId: string,
  expectedAmount: number,
): Promise<unknown> {
  const res = await api.post(`/quotes/${quoteId}/accept`, { expectedAmount });
  return res.data;
}

/**
 * Importe actual si el error es un 409 QUOTE_CHANGED del accept (#62);
 * `null` para cualquier otro error.
 */
export function quoteChangedAmount(err: unknown): number | null {
  const response = (
    err as { response?: { status?: number; data?: unknown } } | undefined
  )?.response;
  const data = response?.data as { code?: unknown; amount?: unknown } | null;
  if (
    response?.status === 409 &&
    data?.code === 'QUOTE_CHANGED' &&
    typeof data.amount === 'number'
  ) {
    return data.amount;
  }
  return null;
}
