import type { PaymentNotice } from '@destrabe/shared';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { getPaymentGateway } from './paymentFactory';
import type { PaymentGateway } from './paymentGateway';
import { settleNotice } from './paymentSettlement';

const log = logger.child({ module: 'paymentCheck' });

export const RETURN_CHECK_INTERVAL_MS = 5_000;
export const SWEEP_CHECK_INTERVAL_MS = 30_000;
export const LATE_CHECK_INTERVAL_MS = 2 * 60_000;
export const LATE_CHECK_WINDOW_MS = 30 * 60_000;
export const SWEEP_CHECK_BATCH = 50;
export const PAYMENT_CHECK_CONCURRENCY = 5;

type Clock = () => Date;
const systemClock: Clock = () => new Date();

export interface CheckOptions {
  transactionId?: string;
  minIntervalMs: number;
  gateway?: PaymentGateway;
  clock?: Clock;
  signal?: AbortSignal;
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

const approvedFirst = (a: PaymentNotice, b: PaymentNotice) =>
  Number(b.status === 'CONFIRMED') - Number(a.status === 'CONFIRMED');

export async function checkAttempt(
  reference: string,
  {
    transactionId,
    minIntervalMs,
    gateway = getPaymentGateway(),
    clock = systemClock,
    signal,
  }: CheckOptions,
): Promise<boolean> {
  if (signal?.aborted) return false;
  if (!(await claimCheck(reference, minIntervalMs, clock()))) return false;
  if (signal?.aborted) return false;
  const notices = await gateway.findTransactions(
    { reference, transactionId },
    signal,
  );
  for (const notice of notices
    .filter((n) => n.reference === reference)
    .sort(approvedFirst)) {
    await settleNotice(notice);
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

const inBackground = new Set<Promise<void>>();

export function checkInBackground(
  reference: string,
  options: CheckOptions,
): void {
  const running = checkAttempt(reference, options).then(
    () => undefined,
    (err) => logCheckFailure(reference, err),
  );
  inBackground.add(running);
  void running.finally(() => inBackground.delete(running));
}

export async function waitForBackgroundChecks(): Promise<void> {
  while (inBackground.size > 0) {
    await Promise.all(inBackground);
  }
}

const checkedBefore = (now: Date, intervalMs: number) => [
  { checkedAt: null },
  { checkedAt: { lte: new Date(now.getTime() - intervalMs) } },
];

export interface SweepOptions {
  clock?: Clock;
  gateway?: PaymentGateway;
  signal?: AbortSignal;
}

export async function checkOpenAttempts({
  clock = systemClock,
  gateway = getPaymentGateway(),
  signal,
}: SweepOptions = {}): Promise<number> {
  const now = clock();
  const select = { reference: true, payment: { select: { dueAt: true } } };
  const open = await prisma.paymentAttempt.findMany({
    where: {
      transactionId: null,
      status: 'PENDING',
      payment: { dueAt: { gt: now } },
      OR: checkedBefore(now, SWEEP_CHECK_INTERVAL_MS),
    },
    orderBy: { payment: { dueAt: 'asc' } },
    take: SWEEP_CHECK_BATCH,
    select,
  });
  const late = await prisma.paymentAttempt.findMany({
    where: {
      transactionId: null,
      status: { in: ['PENDING', 'CLOSED'] },
      payment: {
        dueAt: {
          gt: new Date(now.getTime() - LATE_CHECK_WINDOW_MS),
          lte: now,
        },
      },
      OR: checkedBefore(now, LATE_CHECK_INTERVAL_MS),
    },
    orderBy: { payment: { dueAt: 'desc' } },
    take: SWEEP_CHECK_BATCH - open.length,
    select,
  });
  const due = [...open, ...late];

  let checked = 0;
  let next = 0;
  const worker = async () => {
    while (next < due.length && !signal?.aborted) {
      const { reference, payment } = due[next++];
      const overdue =
        !payment.dueAt || payment.dueAt.getTime() <= now.getTime();
      try {
        const done = await checkAttempt(reference, {
          minIntervalMs: overdue
            ? LATE_CHECK_INTERVAL_MS
            : SWEEP_CHECK_INTERVAL_MS,
          gateway,
          clock,
          signal,
        });
        if (done) checked += 1;
      } catch (err) {
        if (!signal?.aborted) logCheckFailure(reference, err);
      }
    }
  };
  await Promise.all(
    Array.from({ length: PAYMENT_CHECK_CONCURRENCY }, () => worker()),
  );
  return checked;
}
