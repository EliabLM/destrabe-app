import { createHash } from 'node:crypto';
import { z } from 'zod';
import { webhookEventSchema, type PaymentNotice } from '@destrabe/shared';
import { sameSecret } from '../lib/secrets';
import type {
  InitPaymentResult,
  PaymentCharge,
  PaymentGateway,
} from './paymentGateway';

export interface WompiConfig {
  publicKey: string;
  integritySecret: string;
  eventsSecret: string;
}

export const WOMPI_CHECKOUT_URL = 'https://checkout.wompi.co/p/';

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

const transactionSchema = z.object({
  transaction: z.object({
    id: z.string().min(1),
    reference: z.string().min(1),
    amount_in_cents: z.number().int().nonnegative(),
    currency: z.string(),
    status: z.string(),
  }),
});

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
    const { transaction } = parsed.data;
    const status = NOTICE_STATUS[transaction.status];
    if (!status) return { status: 'ignored' };
    if (transaction.amount_in_cents % 100 !== 0) throw failure(400);

    const notice = webhookEventSchema.safeParse({
      reference: transaction.reference,
      transactionId: transaction.id,
      amount: transaction.amount_in_cents / 100,
      currency: transaction.currency,
      status,
    });
    if (!notice.success) throw failure(400);
    return notice.data;
  }
}
