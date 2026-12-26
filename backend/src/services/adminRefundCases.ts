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
import { prisma } from '../lib/prisma';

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
    reference: attempt?.reference ?? null,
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
