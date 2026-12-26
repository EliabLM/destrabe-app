import type { PaymentAttempt, Prisma, RefundCase } from '@prisma/client';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';

const log = logger.child({ module: 'refunds' });

type OpenedCase = Pick<
  RefundCase,
  'id' | 'paymentId' | 'attemptId' | 'amount' | 'reason'
>;

export const owedRefundWhere = {
  OR: [
    { refundCases: { some: { status: 'PENDING' } } },
    { attempts: { some: { status: 'REFUND_PENDING', refundCase: null } } },
  ],
} satisfies Prisma.PaymentWhereInput;

export async function openAttemptRefundCase(
  tx: Prisma.TransactionClient,
  attempt: PaymentAttempt,
): Promise<RefundCase> {
  return tx.refundCase.create({
    data: {
      paymentId: attempt.paymentId,
      attemptId: attempt.id,
      amount: attempt.receivedAmount ?? attempt.amount,
      currency: attempt.receivedCurrency ?? attempt.currency,
      reason: attempt.refundReason ?? 'SERVICE_CHANGED',
    },
  });
}

export function logRefundCaseOpened(opened: OpenedCase): void {
  log.info(
    {
      event: 'refund_case_opened',
      paymentId: opened.paymentId,
      attemptId: opened.attemptId,
      refundCaseId: opened.id,
      amount: opened.amount,
      reason: opened.reason,
    },
    'refund case opened',
  );
}

export async function openMissingRefundCases(): Promise<number> {
  const opened = await prisma.$queryRaw<OpenedCase[]>`
    INSERT INTO "RefundCase"
      (id, "paymentId", "attemptId", amount, currency, reason, "createdAt", "updatedAt")
    SELECT gen_random_uuid()::text, a."paymentId", a.id,
      COALESCE(a."receivedAmount", a.amount),
      COALESCE(a."receivedCurrency", a.currency),
      COALESCE(a."refundReason"::text, 'SERVICE_CHANGED')::"RefundCaseReason",
      a."updatedAt", a."updatedAt"
    FROM "PaymentAttempt" AS a
    WHERE a.status = 'REFUND_PENDING'::"PaymentAttemptStatus"
      AND NOT EXISTS (
        SELECT 1 FROM "RefundCase" AS c WHERE c."attemptId" = a.id
      )
    ON CONFLICT ("attemptId") DO NOTHING
    RETURNING id, "paymentId", "attemptId", amount, reason::text AS reason`;
  opened.forEach(logRefundCaseOpened);
  return opened.length;
}
