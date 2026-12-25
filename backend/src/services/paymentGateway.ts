import { createHash, timingSafeEqual } from 'node:crypto';
import { env } from '../lib/env';
import { ConflictError } from '../lib/errors';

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
  }): Promise<InitPaymentResult>;

  processWebhook(
    payload: unknown,
    headers?: WebhookHeaders,
  ): Promise<{
    paymentId: string;
    status: 'CONFIRMED' | 'FAILED' | 'ignored';
  }>;
}

export class StubPaymentGateway implements PaymentGateway {
  async initPayment(payment: {
    id: string;
    amount: number;
  }): Promise<InitPaymentResult> {
    return { gatewayPaymentId: `stub-${payment.id}`, simulated: true };
  }

  async processWebhook(
    payload: unknown,
    headers?: WebhookHeaders,
  ): Promise<{
    paymentId: string;
    status: 'CONFIRMED' | 'FAILED';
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

export class AlreadyProcessedError extends ConflictError {
  constructor(message = 'Payment already processed') {
    super(message, 'ALREADY_PROCESSED');
    this.name = 'AlreadyProcessedError';
  }
}

export class PaymentPendingError extends ConflictError {
  constructor(message = 'Payment is required before completing service') {
    super(message, 'PAYMENT_PENDING');
    this.name = 'PaymentPendingError';
  }
}

export class PaymentExpiredError extends ConflictError {
  constructor(message = 'Payment deadline passed') {
    super(message, 'PAYMENT_EXPIRED');
    this.name = 'PaymentExpiredError';
  }
}

export class PaymentGatewayError extends Error {
  status = 502;
  code = 'PAYMENT_GATEWAY_ERROR' as const;

  constructor(
    message = 'Payment gateway error',
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'PaymentGatewayError';
  }
}
