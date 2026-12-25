import { createHash } from 'node:crypto';
import { z } from 'zod';
import { webhookEventSchema, type PaymentNotice } from '@destrabe/shared';
import { sameSecret } from '../lib/secrets';
import {
  PaymentGatewayError,
  type InitPaymentResult,
  type PaymentCharge,
  type PaymentGateway,
  type TransactionQuery,
} from './paymentGateway';

export interface WompiConfig {
  publicKey: string;
  integritySecret: string;
  eventsSecret: string;
  privateKey: string;
  returnUrl: string;
}

export const WOMPI_CHECKOUT_URL = 'https://checkout.wompi.co/p/';

export const WOMPI_API_URL = {
  sandbox: 'https://sandbox.wompi.co/v1',
  production: 'https://production.wompi.co/v1',
} as const;

export const WOMPI_TIMEOUT_MS = 5_000;

const SIGNED_PROPERTIES = [
  'transaction.id',
  'transaction.status',
  'transaction.amount_in_cents',
];

const MAX_SIGNED_VALUE_LENGTH = 255;

const NOTICE_STATUS: Record<string, PaymentNotice['status']> = {
  APPROVED: 'CONFIRMED',
  DECLINED: 'FAILED',
  VOIDED: 'FAILED',
  ERROR: 'FAILED',
};

const eventSchema = z.object({
  event: z.string().min(1),
  data: z.record(z.string(), z.unknown()),
  timestamp: z.number().int(),
});

const signatureSchema = z.object({
  properties: z.array(z.string().min(1)).min(1),
  checksum: z.string().min(1),
});

const wompiTransactionSchema = z.object({
  id: z.string().min(1),
  reference: z.string().min(1),
  amount_in_cents: z.number().int().nonnegative(),
  currency: z.string(),
  status: z.string(),
});

type WompiTransaction = z.infer<typeof wompiTransactionSchema>;

const transactionSchema = z.object({ transaction: wompiTransactionSchema });

const singleResponseSchema = z.object({ data: wompiTransactionSchema });
const listResponseSchema = z.object({ data: z.array(wompiTransactionSchema) });

const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('hex');

export function integritySignature(
  charge: {
    reference: string;
    amountInCents: number;
    currency: string;
    expirationTime?: string;
  },
  secret: string,
): string {
  return sha256(
    `${charge.reference}${charge.amountInCents}${charge.currency}${charge.expirationTime ?? ''}${secret}`,
  );
}

function signedValue(data: unknown, path: string): string | null {
  let value: unknown = data;
  for (const key of path.split('.')) {
    if (typeof value !== 'object' || value === null || !(key in value)) {
      return null;
    }
    value = (value as Record<string, unknown>)[key];
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }
  return null;
}

export function eventChecksum(
  event: {
    data: unknown;
    signature: { properties: string[] };
    timestamp: number;
  },
  secret: string,
): string | null {
  let chain = '';
  for (const property of event.signature.properties) {
    const value = signedValue(event.data, property);
    if (value === null) return null;
    chain += value;
  }
  return sha256(`${chain}${event.timestamp}${secret}`);
}

function toNotice(
  transaction: WompiTransaction,
): PaymentNotice | 'ignored' | 'invalid' {
  const status = NOTICE_STATUS[transaction.status];
  if (!status) return 'ignored';
  if (transaction.amount_in_cents % 100 !== 0) return 'invalid';
  const notice = webhookEventSchema.safeParse({
    reference: transaction.reference,
    transactionId: transaction.id,
    amount: transaction.amount_in_cents / 100,
    currency: transaction.currency,
    status,
  });
  return notice.success ? notice.data : 'invalid';
}

function failure(status: 400 | 401) {
  const [message, code] =
    status === 401
      ? ['Invalid event signature', 'INVALID_SIGNATURE']
      : ['Validation error', 'VALIDATION_ERROR'];
  return Object.assign(new Error(message), { status, code });
}

export class WompiPaymentGateway implements PaymentGateway {
  constructor(private readonly config: WompiConfig) {}

  async initPayment(charge: PaymentCharge): Promise<InitPaymentResult> {
    const amountInCents = charge.amount * 100;
    const expirationTime = charge.expiresAt.toISOString();
    const params = new URLSearchParams({
      'public-key': this.config.publicKey,
      currency: charge.currency,
      'amount-in-cents': String(amountInCents),
      reference: charge.reference,
      'expiration-time': expirationTime,
      'signature:integrity': integritySignature(
        {
          reference: charge.reference,
          amountInCents,
          currency: charge.currency,
          expirationTime,
        },
        this.config.integritySecret,
      ),
      'redirect-url': `${this.config.returnUrl}/${encodeURIComponent(charge.reference)}`,
    });
    return {
      gatewayPaymentId: charge.reference,
      redirectUrl: `${WOMPI_CHECKOUT_URL}?${params}`,
    };
  }

  async processWebhook(
    payload: unknown,
  ): Promise<PaymentNotice | { status: 'ignored' }> {
    const event = eventSchema.safeParse(payload);
    if (!event.success) throw failure(400);
    const signature = signatureSchema.safeParse(
      (payload as { signature?: unknown }).signature,
    );
    if (!signature.success) throw failure(401);
    const { properties, checksum } = signature.data;
    if (
      properties.length !== SIGNED_PROPERTIES.length ||
      properties.some((p, i) => p !== SIGNED_PROPERTIES[i])
    ) {
      throw failure(401);
    }
    const values = properties.map((p) => signedValue(event.data.data, p));
    if (values.some((v) => v !== null && v.length > MAX_SIGNED_VALUE_LENGTH)) {
      throw failure(400);
    }
    const expected = eventChecksum(
      { ...event.data, signature: signature.data },
      this.config.eventsSecret,
    );
    if (
      !expected ||
      !sameSecret(checksum.toLowerCase(), expected.toLowerCase())
    ) {
      throw failure(401);
    }

    if (event.data.event !== 'transaction.updated') {
      return { status: 'ignored' };
    }
    const parsed = transactionSchema.safeParse(event.data.data);
    if (!parsed.success) throw failure(400);
    const notice = toNotice(parsed.data.transaction);
    if (notice === 'ignored') return { status: 'ignored' };
    if (notice === 'invalid') throw failure(400);
    return notice;
  }

  async findTransactions(
    { reference, transactionId }: TransactionQuery,
    signal?: AbortSignal,
  ): Promise<PaymentNotice[]> {
    const path = transactionId
      ? `/transactions/${encodeURIComponent(transactionId)}`
      : `/transactions?${new URLSearchParams({ reference })}`;
    const body = await this.get(path, signal);
    if (body === null) return [];

    const parsed = transactionId
      ? singleResponseSchema.safeParse(body)
      : listResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new PaymentGatewayError('Unexpected Wompi transaction response');
    }
    const transactions = Array.isArray(parsed.data.data)
      ? parsed.data.data
      : [parsed.data.data];

    const notices: PaymentNotice[] = [];
    for (const transaction of transactions) {
      if (transaction.reference !== reference) continue;
      const notice = toNotice(transaction);
      if (notice === 'invalid') {
        throw new PaymentGatewayError('Unexpected Wompi transaction amount');
      }
      if (notice !== 'ignored') notices.push(notice);
    }
    return notices;
  }

  private apiUrl(): string {
    return this.config.privateKey.startsWith('prv_prod_')
      ? WOMPI_API_URL.production
      : WOMPI_API_URL.sandbox;
  }

  private async get(path: string, outside?: AbortSignal): Promise<unknown> {
    const timeout = AbortSignal.timeout(WOMPI_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(`${this.apiUrl()}${path}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.config.privateKey}`,
          Accept: 'application/json',
        },
        signal: outside ? AbortSignal.any([timeout, outside]) : timeout,
      });
    } catch (err) {
      throw new PaymentGatewayError('Wompi request failed', { cause: err });
    }
    if (res.status === 404) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new PaymentGatewayError(`Wompi responded with HTTP ${res.status}`);
    }
    try {
      return await res.json();
    } catch (err) {
      throw new PaymentGatewayError('Unexpected Wompi transaction response', {
        cause: err,
      });
    }
  }
}
