import { quoteEstimateSchema, type QuoteEstimate } from '@destrabe/shared';
import { api } from './api';

export interface QuoteItem {
  id: string;
  amount: number;
  commission: number;
  operatorAmount: number;
  estimatedMinutes: number | null;
  note: string | null;
  operatorProfileId?: string;
  operator?: {
    truckType: string;
    rating: number | null;
    hasPhoto?: boolean;
    photoVersion?: string | null;
  };
  createdAt?: string;
}

export interface CreateQuoteInput {
  amount: number;
  estimatedMinutes: number;
  note?: string;
}

export interface CreateQuoteResponse {
  id: string;
  amount: number;
  estimatedMinutes: number | null;
  note: string | null;
}

export async function listQuotes(serviceId: string): Promise<QuoteItem[]> {
  const res = await api.get<QuoteItem[]>(`/services/${serviceId}/quotes`);
  return res.data;
}

export async function createQuote(
  serviceId: string,
  data: CreateQuoteInput,
): Promise<CreateQuoteResponse & { replaced: boolean }> {
  const res = await api.post<CreateQuoteResponse>(
    `/services/${serviceId}/quotes`,
    data,
  );
  return { ...res.data, replaced: res.status === 200 };
}

export async function estimateQuote(amount: number): Promise<QuoteEstimate> {
  const res = await api.get('/quotes/estimate', { params: { amount } });
  return quoteEstimateSchema.parse(res.data);
}

export async function acceptQuote(
  quoteId: string,
  expectedAmount: number,
): Promise<unknown> {
  const res = await api.post(`/quotes/${quoteId}/accept`, { expectedAmount });
  return res.data;
}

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
