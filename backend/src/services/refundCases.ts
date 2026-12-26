import type { PaymentAttempt, Prisma, RefundCase } from '@prisma/client';
import type { ListRefundCasesResponse } from '@destrabe/shared';
import {
  afterCursor,
  encodeListCursor,
  type ListCursor,
} from '../lib/listCursor';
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

export async function listRefundCases(
  userId: string,
  page: { limit: number; after: ListCursor | null },
): Promise<ListRefundCasesResponse> {
  const rows = await prisma.refundCase.findMany({
    where: {
      payment: { service: { client: { userId } } },
      ...(page.after ? afterCursor(page.after) : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: page.limit + 1,
    select: {
      id: true,
      amount: true,
      currency: true,
      reason: true,
      status: true,
      createdAt: true,
      closedAt: true,
      payment: { select: { serviceId: true } },
    },
  });
  const items = rows.slice(0, page.limit);
  const last = items.at(-1);
  return {
    items: items.map(({ payment, ...row }) => ({
      ...row,
      serviceId: payment.serviceId,
      createdAt: row.createdAt.toISOString(),
      closedAt: row.closedAt?.toISOString() ?? null,
    })),
    nextCursor:
      rows.length > page.limit && last ? encodeListCursor(last) : null,
  };
}
