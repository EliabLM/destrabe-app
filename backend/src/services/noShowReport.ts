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
  readPaidState,
  type Db,
  type PaidCancellation,
  type Party,
  type Requester,
} from './paidCancellation';

export function noShowReportableFrom(input: {
  confirmedAt: Date;
  estimatedMinutes: number | null | undefined;
}): Date {
  const arrival = Math.min(
    input.estimatedMinutes ?? NO_SHOW_DEFAULT_ARRIVAL_MINUTES,
    QUOTE_ARRIVAL_MAX_MINUTES,
  );
  return new Date(
    input.confirmedAt.getTime() + (arrival + NO_SHOW_MARGIN_MINUTES) * 60_000,
  );
}

export function toNoShowView(reportableFrom: Date) {
  return { reportableFrom: reportableFrom.toISOString() };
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

async function findReporter(
  serviceId: string,
  user: Requester,
): Promise<Party | null> {
  const party = await findParty(serviceId, user);
  return party?.role === 'CLIENT' ? party : null;
}

async function readReportable(db: Db, serviceId: string, lock: boolean) {
  const paid = await readPaidState(db, serviceId, lock);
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
