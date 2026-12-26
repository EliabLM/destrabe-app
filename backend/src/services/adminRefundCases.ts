import type { Prisma } from '@prisma/client';
import {
  refundDueDate,
  type AdminRefundCaseItem,
  type ListAdminRefundCasesResponse,
  type RefundCaseStatus,
} from '@destrabe/shared';
import {
  afterCursor,
  encodeListCursor,
  type ListCursor,
} from '../lib/listCursor';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';

const log = logger.child({ module: 'refunds' });

const reportCount = { _count: { select: { noShowReports: true } } } as const;

const adminCaseSelect = {
  id: true,
  amount: true,
  currency: true,
  reason: true,
  status: true,
  note: true,
  createdAt: true,
  closedAt: true,
  closedBy: { select: { id: true, name: true } },
  attempt: { select: { reference: true, transactionId: true } },
  payment: {
    select: {
      serviceId: true,
      service: {
        select: {
          client: {
            select: { user: { select: { phoneNumber: true } }, ...reportCount },
          },
          assignedOperator: { select: reportCount },
        },
      },
    },
  },
} satisfies Prisma.RefundCaseSelect;

type AdminCaseRow = Prisma.RefundCaseGetPayload<{
  select: typeof adminCaseSelect;
}>;

function gatewayReference({
  reference,
  transactionId,
}: NonNullable<AdminCaseRow['attempt']>): string {
  const extraChargeSuffix = `:${transactionId}`;
  return reference.endsWith(extraChargeSuffix)
    ? reference.slice(0, -extraChargeSuffix.length)
    : reference;
}

function toAdminItem({
  payment,
  attempt,
  createdAt,
  closedAt,
  ...row
}: AdminCaseRow): AdminRefundCaseItem {
  const { client, assignedOperator } = payment.service;
  return {
    ...row,
    serviceId: payment.serviceId,
    createdAt: createdAt.toISOString(),
    dueDate: refundDueDate(createdAt),
    clientPhone: client.user.phoneNumber,
    reference: attempt && gatewayReference(attempt),
    transactionId: attempt?.transactionId ?? null,
    clientReports: client._count.noShowReports,
    operatorReports: assignedOperator?._count.noShowReports ?? null,
    closedAt: closedAt?.toISOString() ?? null,
  };
}

export async function listAdminRefundCases(
  status: RefundCaseStatus,
  page: { limit: number; after: ListCursor | null },
): Promise<ListAdminRefundCasesResponse> {
  const direction = status === 'PENDING' ? 'asc' : 'desc';
  const rows = await prisma.refundCase.findMany({
    where: {
      status,
      ...(page.after ? afterCursor(page.after, direction) : {}),
    },
    orderBy: [{ createdAt: direction }, { id: direction }],
    take: page.limit + 1,
    select: adminCaseSelect,
  });
  const items = rows.slice(0, page.limit);
  const last = items.at(-1);
  return {
    items: items.map(toAdminItem),
    nextCursor:
      rows.length > page.limit && last ? encodeListCursor(last) : null,
  };
}

export async function closeRefundCase(
  id: string,
  adminId: string,
  note: string | undefined,
): Promise<AdminRefundCaseItem | null> {
  const result = await prisma.$transaction(async (tx) => {
    const [admin] = await tx.$queryRaw<{ role: string }[]>`
      SELECT role::text AS role FROM "User"
      WHERE id = ${adminId} AND "deletedAt" IS NULL FOR SHARE`;
    if (admin?.role !== 'ADMIN') return null;

    const found = await tx.refundCase.findUnique({
      where: { id },
      select: { paymentId: true, attempt: { select: { status: true } } },
    });
    if (!found) return null;
    const { paymentId, attempt } = found;
    await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${paymentId} FOR UPDATE`;

    const { count } = await tx.refundCase.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status: 'DONE',
        closedAt: new Date(),
        closedByUserId: adminId,
        note: note || null,
      },
    });
    const confirmedService = !attempt || attempt.status === 'APPROVED';
    if (count === 1 && confirmedService) {
      await tx.payment.updateMany({
        where: { id: paymentId, status: 'CONFIRMED' },
        data: { status: 'REFUNDED' },
      });
    }
    const row = await tx.refundCase.findUniqueOrThrow({
      where: { id },
      select: adminCaseSelect,
    });
    return { row, paymentId, closed: count === 1 };
  });
  if (!result) return null;

  if (result.closed) {
    log.info(
      {
        event: 'refund_case_closed',
        refundCaseId: id,
        paymentId: result.paymentId,
        closedByUserId: adminId,
      },
      'refund case closed',
    );
  }
  return toAdminItem(result.row);
}
