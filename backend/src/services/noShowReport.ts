import type { NoShowReport } from '@prisma/client';
import {
  NO_SHOW_DEFAULT_ARRIVAL_MINUTES,
  NO_SHOW_MARGIN_MINUTES,
  QUOTE_ARRIVAL_MAX_MINUTES,
} from '@destrabe/shared';
import { ConflictError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import {
  closePaidService,
  findParty,
  lockAccounts,
  logRefundCase,
  NotActiveError,
  readPaidState,
  type Db,
  type PaidCancellation,
  type Party,
  type Requester,
} from './paidCancellation';

function countedMinutes(estimatedMinutes: number): number {
  return Math.min(estimatedMinutes, QUOTE_ARRIVAL_MAX_MINUTES);
}

export function noShowReportableFrom(input: {
  confirmedAt: Date;
  estimatedMinutes: number | null | undefined;
}): Date {
  const arrival = countedMinutes(
    input.estimatedMinutes ?? NO_SHOW_DEFAULT_ARRIVAL_MINUTES,
  );
  return new Date(
    input.confirmedAt.getTime() + (arrival + NO_SHOW_MARGIN_MINUTES) * 60_000,
  );
}

export function toNoShowView(reportableFrom: Date) {
  return { reportableFrom: reportableFrom.toISOString() };
}

export async function readOperatorReport(serviceId: string) {
  const report = await prisma.noShowReport.findUnique({
    where: { serviceId },
    select: {
      createdAt: true,
      service: {
        select: {
          acceptedQuote: { select: { estimatedMinutes: true } },
          payment: { select: { confirmedAt: true, updatedAt: true } },
        },
      },
    },
  });
  if (!report) return null;
  const { acceptedQuote, payment } = report.service;
  const estimatedMinutes = acceptedQuote?.estimatedMinutes ?? null;
  const confirmedAt = payment?.confirmedAt ?? payment?.updatedAt;
  return {
    createdAt: report.createdAt,
    arrivalMinutes:
      estimatedMinutes === null ? null : countedMinutes(estimatedMinutes),
    reportableFrom: confirmedAt
      ? noShowReportableFrom({ confirmedAt, estimatedMinutes })
      : report.createdAt,
  };
}

class ReportTooEarlyError extends ConflictError {
  constructor(reportableFrom: Date) {
    super(
      'It is too early to report the operator',
      'REPORT_TOO_EARLY',
      toNoShowView(reportableFrom),
    );
  }
}

class NotReportableError extends ConflictError {
  constructor() {
    super('Only an active service can be reported', 'NOT_REPORTABLE');
  }
}

async function findReporter(
  serviceId: string,
  user: Requester,
): Promise<Party | null> {
  const party = await findParty(serviceId, user);
  return party?.role === 'CLIENT' ? party : null;
}

async function readReportable(db: Db, serviceId: string, lock: boolean) {
  const paid = await readPaidState(db, serviceId, lock).catch(
    (err: unknown) => {
      throw err instanceof NotActiveError ? new NotReportableError() : err;
    },
  );
  const service = await db.service.findUniqueOrThrow({
    where: { id: serviceId },
    select: {
      clientProfileId: true,
      acceptedQuote: { select: { estimatedMinutes: true } },
    },
  });
  return {
    paid,
    clientProfileId: service.clientProfileId,
    reportableFrom: noShowReportableFrom({
      confirmedAt: paid.confirmedAt,
      estimatedMinutes: service.acceptedQuote?.estimatedMinutes,
    }),
  };
}

export async function previewNoShow(
  serviceId: string,
  user: Requester,
): Promise<Date | null> {
  const party = await findReporter(serviceId, user);
  if (!party) return null;
  return (await readReportable(prisma, serviceId, false)).reportableFrom;
}

export async function reportNoShow(
  serviceId: string,
  user: Requester,
): Promise<(PaidCancellation & { noShowReport: NoShowReport }) | null> {
  const party = await findReporter(serviceId, user);
  if (!party) return null;

  const result = await prisma.$transaction(async (tx) => {
    await lockAccounts(tx, party);
    const { paid, clientProfileId, reportableFrom } = await readReportable(
      tx,
      serviceId,
      true,
    );
    const { operatorProfileId } = party;
    if (!operatorProfileId) {
      throw new ConflictError('Service has no assigned operator');
    }
    const now = new Date();
    if (now.getTime() < reportableFrom.getTime()) {
      throw new ReportTooEarlyError(reportableFrom);
    }
    const closed = await closePaidService(tx, {
      serviceId,
      party,
      paid,
      now,
      reason: 'OPERATOR_NO_SHOW',
    });
    const noShowReport = await tx.noShowReport.create({
      data: { serviceId, clientProfileId, operatorProfileId, createdAt: now },
    });
    return { ...closed, noShowReport };
  });

  if (result.refundCase) logRefundCase(serviceId, result.refundCase);
  return result;
}
