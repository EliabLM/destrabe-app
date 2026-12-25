import { webhookEventSchema, type PaymentNotice } from '@destrabe/shared';
import { env } from '../lib/env';
import { ConflictError } from '../lib/errors';
import { sameSecret } from '../lib/secrets';

export type WebhookHeaders = Record<string, string | string[] | undefined>;

export interface InitPaymentResult {
  gatewayPaymentId: string;
  redirectUrl?: string;
  simulated?: boolean;
}

export interface PaymentCharge {
  reference: string;
  amount: number;
  currency: string;
  expiresAt: Date;
}

export interface TransactionQuery {
  reference: string;
  transactionId?: string;
}

export interface PaymentGateway {
  initPayment(charge: PaymentCharge): Promise<InitPaymentResult>;

  findTransactions(
    query: TransactionQuery,
    signal?: AbortSignal,
  ): Promise<PaymentNotice[]>;

  processWebhook(
    payload: unknown,
    headers?: WebhookHeaders,
  ): Promise<PaymentNotice | { status: 'ignored' }>;
}

export class StubPaymentGateway implements PaymentGateway {
  async initPayment({ reference }: PaymentCharge): Promise<InitPaymentResult> {
    return { gatewayPaymentId: `stub-${reference}`, simulated: true };
  }

  async findTransactions(): Promise<PaymentNotice[]> {
    return [];
  }

  async processWebhook(
    payload: unknown,
    headers?: WebhookHeaders,
  ): Promise<PaymentNotice> {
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

    const notice = webhookEventSchema.safeParse(payload);
    if (!notice.success) {
      throw Object.assign(new Error('Validation error'), {
        status: 400,
        code: 'VALIDATION_ERROR',
      });
    }
    return notice.data;
  }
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
