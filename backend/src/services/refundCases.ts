import type { PaymentAttempt, Prisma, RefundCase } from '@prisma/client';
import {
  refundDueDate,
  ServiceType,
  type ListRefundCasesResponse,
  type ServiceRefundCase,
} from '@destrabe/shared';
import {
  afterCursor,
  encodeListCursor,
  type ListCursor,
} from '../lib/listCursor';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { PAYMENT_CURRENCY } from './paymentAttempts';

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

export async function owedRefundAmount(
  tx: Prisma.TransactionClient,
  clientProfileId: string,
): Promise<number> {
  const payment = { service: { clientProfileId } };
  const cases = await tx.refundCase.aggregate({
    where: { payment, status: 'PENDING', currency: PAYMENT_CURRENCY },
    _sum: { amount: true },
  });
  const withoutCase = await tx.paymentAttempt.aggregate({
    where: {
      payment,
      status: 'REFUND_PENDING',
      receivedCurrency: PAYMENT_CURRENCY,
      refundCase: null,
    },
    _sum: { receivedAmount: true },
  });
  return (cases._sum.amount ?? 0) + (withoutCase._sum.receivedAmount ?? 0);
}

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

const CLIENT_CASE_FIELDS = {
  id: true,
  amount: true,
  currency: true,
  reason: true,
  status: true,
  createdAt: true,
  closedAt: true,
  payment: {
    select: {
      serviceId: true,
      service: { select: { type: true, createdAt: true } },
    },
  },
} satisfies Prisma.RefundCaseSelect;

type ClientCase = Prisma.RefundCaseGetPayload<{
  select: typeof CLIENT_CASE_FIELDS;
}>;

function toClientCase({ payment, ...row }: ClientCase): ServiceRefundCase {
  return {
    ...row,
    serviceId: payment.serviceId,
    createdAt: row.createdAt.toISOString(),
    closedAt: row.closedAt?.toISOString() ?? null,
    dueDate: refundDueDate(row.createdAt),
  };
}

export async function serviceRefundCases(
  serviceId: string,
): Promise<ServiceRefundCase[]> {
  const rows = await prisma.refundCase.findMany({
    where: { payment: { serviceId } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: CLIENT_CASE_FIELDS,
  });
  return rows.map(toClientCase);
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
    select: CLIENT_CASE_FIELDS,
  });
  const items = rows.slice(0, page.limit);
  const last = items.at(-1);
  return {
    items: items.map((row) => ({
      ...toClientCase(row),
      serviceType: ServiceType[row.payment.service.type],
      serviceCreatedAt: row.payment.service.createdAt.toISOString(),
    })),
    nextCursor:
      rows.length > page.limit && last ? encodeListCursor(last) : null,
  };
}
