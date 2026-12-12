import { z } from 'zod';
import { PaymentStatus } from '../types/payment';

export const paymentStatusSchema = z.nativeEnum(PaymentStatus);

export const webhookEventSchema = z.object({
  paymentId: z.string().min(1, 'paymentId is required'),
  status: z.enum(['CONFIRMED', 'FAILED']),
  gatewayReference: z.string().optional(),
});

export const initPaymentResponseSchema = z.object({
  gatewayPaymentId: z.string(),
  redirectUrl: z.string().optional(),
  simulated: z.boolean().optional(),
});

export const simulatePaymentSchema = z.object({
  result: z.enum(['approved', 'rejected']),
});

export type SimulatePaymentInput = z.infer<typeof simulatePaymentSchema>;
