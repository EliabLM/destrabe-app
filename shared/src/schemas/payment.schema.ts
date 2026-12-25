import { z } from 'zod';
import { PaymentStatus } from '../types/payment';

export const paymentStatusSchema = z.nativeEnum(PaymentStatus);

const POSTGRES_INT_MAX = 2_147_483_647;

export const webhookEventSchema = z.object({
  reference: z.string().min(1),
  transactionId: z.string().min(1),
  amount: z.number().int().nonnegative().max(POSTGRES_INT_MAX),
  currency: z.string().length(3),
  status: z.enum(['CONFIRMED', 'FAILED']),
});

export type PaymentNotice = z.infer<typeof webhookEventSchema>;

export const initPaymentResponseSchema = z.object({
  gatewayPaymentId: z.string(),
  reference: z.string(),
  redirectUrl: z.string().optional(),
  simulated: z.boolean().optional(),
});

export const simulatePaymentSchema = z.object({
  result: z.enum(['approved', 'rejected']),
});

export type SimulatePaymentInput = z.infer<typeof simulatePaymentSchema>;
