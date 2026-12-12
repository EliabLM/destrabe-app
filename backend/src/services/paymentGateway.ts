import { createHash, timingSafeEqual } from 'node:crypto';
import { env } from '../lib/env';

export type WebhookHeaders = Record<string, string | string[] | undefined>;

export interface InitPaymentResult {
  gatewayPaymentId: string;
  redirectUrl?: string;
  simulated?: boolean;
}

export interface PaymentGateway {
  initPayment(payment: {
    id: string;
    amount: number;
    commission: number;
    operatorAmount: number;
  }): Promise<InitPaymentResult>;

  processWebhook(
    payload: unknown,
    headers?: WebhookHeaders,
  ): Promise<{
    paymentId: string;
    status: 'CONFIRMED' | 'FAILED' | 'ignored';
    gatewayReference?: string;
  }>;
}

export class StubPaymentGateway implements PaymentGateway {
  async initPayment(payment: {
    id: string;
    amount: number;
    commission: number;
    operatorAmount: number;
  }): Promise<InitPaymentResult> {
    return { gatewayPaymentId: `stub-${payment.id}`, simulated: true };
  }

  async processWebhook(
    payload: unknown,
    headers?: WebhookHeaders,
  ): Promise<{
    paymentId: string;
    status: 'CONFIRMED' | 'FAILED';
    gatewayReference?: string;
  }> {
    const token = headers?.['x-webhook-token'];
    if (
      typeof token !== 'string' ||
      !env.PAYMENT_WEBHOOK_TOKEN ||
      !sameSecret(token, env.PAYMENT_WEBHOOK_TOKEN)
    ) {
      throw Object.assign(new Error('Invalid webhook token'), {
        status: 401,
        code: 'UNAUTHORIZED',
      });
    }

    const data = (payload ?? {}) as { paymentId: string; status: string };
    return {
      paymentId: data.paymentId,
      status: data.status === 'FAILED' ? 'FAILED' : 'CONFIRMED',
    };
  }
}

function sameSecret(received: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(received), digest(expected));
}

export class AlreadyProcessedError extends Error {
  status = 409;
  code = 'ALREADY_PROCESSED' as const;

  constructor(message = 'Payment already processed') {
    super(message);
    this.name = 'AlreadyProcessedError';
  }
}

export class PaymentPendingError extends Error {
  status = 409;
  code = 'PAYMENT_PENDING' as const;

  constructor(message = 'Payment is required before completing service') {
    super(message);
    this.name = 'PaymentPendingError';
  }
}

export class MercadoPagoError extends Error {
  status = 502;
  code = 'MERCADOPAGO_ERROR' as const;

  constructor(
    message = 'MercadoPago integration error',
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'MercadoPagoError';
  }
}
