import { ServiceStatus } from '@destrabe/shared';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { getPaymentGateway } from './paymentFactory';
import type { PaymentGateway } from './paymentGateway';
import { settleNotice } from './paymentSettlement';

const log = logger.child({ module: 'paymentCheck' });

export const RETURN_CHECK_INTERVAL_MS = 5_000;
export const SWEEP_CHECK_INTERVAL_MS = 30_000;
export const SWEEP_CHECK_BATCH = 50;

export interface CheckOptions {
  transactionId?: string;
  minIntervalMs: number;
  gateway?: PaymentGateway;
  now?: Date;
}

async function claimCheck(
  reference: string,
  minIntervalMs: number,
  now: Date,
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const found = await tx.paymentAttempt.findUnique({
      where: { reference },
      select: { paymentId: true },
    });
    if (!found) return false;
    await tx.$queryRaw`
      SELECT id FROM "Payment" WHERE id = ${found.paymentId} FOR UPDATE`;
    const { count } = await tx.paymentAttempt.updateMany({
      where: {
        reference,
        transactionId: null,
        status: { in: ['PENDING', 'CLOSED'] },
        OR: [
          { checkedAt: null },
          { checkedAt: { lte: new Date(now.getTime() - minIntervalMs) } },
        ],
      },
      data: { checkedAt: now },
    });
    return count === 1;
  });
}

export async function checkAttempt(
  reference: string,
  {
    transactionId,
    minIntervalMs,
    gateway = getPaymentGateway(),
    now = new Date(),
  }: CheckOptions,
): Promise<boolean> {
  if (!(await claimCheck(reference, minIntervalMs, now))) return false;
  const notices = await gateway.findTransactions({ reference, transactionId });
  for (const notice of notices) {
    if (notice.reference === reference) await settleNotice(notice);
  }
  return true;
}

export function logCheckFailure(reference: string, err: unknown): void {
  log.warn(
    {
      event: 'payment_check_failed',
      reference,
      reason: err instanceof Error ? err.message : 'unknown',
    },
    'payment check against the gateway failed',
  );
}

export async function checkOpenAttempts(
  now: Date = new Date(),
  gateway: PaymentGateway = getPaymentGateway(),
): Promise<number> {
  const open = await prisma.paymentAttempt.findMany({
    where: {
      status: 'PENDING',
      transactionId: null,
      OR: [
        { checkedAt: null },
        {
          checkedAt: {
            lte: new Date(now.getTime() - SWEEP_CHECK_INTERVAL_MS),
          },
        },
      ],
      payment: {
        status: 'PENDING',
        dueAt: { gt: now },
        service: { status: ServiceStatus.AWAITING_PAYMENT },
      },
    },
    orderBy: { payment: { dueAt: 'asc' } },
    take: SWEEP_CHECK_BATCH,
    select: { reference: true },
  });

  let checked = 0;
  for (const { reference } of open) {
    try {
      if (
        await checkAttempt(reference, {
          minIntervalMs: SWEEP_CHECK_INTERVAL_MS,
          gateway,
          now,
        })
      ) {
        checked += 1;
      }
    } catch (err) {
      logCheckFailure(reference, err);
    }
  }
  return checked;
}
