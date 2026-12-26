import type { Prisma, RefundCase, Service } from '@prisma/client';
import {
  CLIENT_REFUND_WINDOW_MINUTES,
  ServiceStatus,
  type RefundOutcome,
} from '@destrabe/shared';
import { ConflictError } from '../lib/errors';
import { logger } from '../lib/logger';
import { notifyClient } from '../lib/notifications';
import { prisma } from '../lib/prisma';
import { lockActiveAccount, lockQuoteAccounts } from './accountDeletion';
import { PAYMENT_CURRENCY } from './paymentAttempts';
import { moveService } from './serviceMachine';

const log = logger.child({ module: 'services' });

export type CancellingRole = 'CLIENT' | 'OPERATOR';

export interface RefundDecision {
  refund: RefundOutcome;
  refundAmount: number;
  refundableUntil: Date | null;
}

export function refundDecision(input: {
  role: CancellingRole;
  confirmedAt: Date;
  now: Date;
  amount: number;
}): RefundDecision {
  if (input.role === 'OPERATOR') {
    return {
      refund: 'FULL',
      refundAmount: input.amount,
      refundableUntil: null,
    };
  }
  const refundableUntil = new Date(
    input.confirmedAt.getTime() + CLIENT_REFUND_WINDOW_MINUTES * 60_000,
  );
  return input.now.getTime() <= refundableUntil.getTime()
    ? { refund: 'FULL', refundAmount: input.amount, refundableUntil }
    : { refund: 'NONE', refundAmount: 0, refundableUntil };
}

export function toCancellationView(decision: RefundDecision) {
  return {
    refund: decision.refund,
    refundAmount: decision.refundAmount,
    refundableUntil: decision.refundableUntil?.toISOString() ?? null,
  };
}

class RefundChangedError extends ConflictError {
  constructor(decision: RefundDecision) {
    super(
      'Refund rule changed, confirm again',
      'REFUND_CHANGED',
      toCancellationView(decision),
    );
  }
}

class NotActiveError extends ConflictError {
  constructor() {
    super('Only an active service can be cancelled this way');
  }
}

interface Requester {
  id: string;
  role: string;
}

interface Party {
  role: CancellingRole;
  clientUserId: string;
  operatorProfileId: string | null;
}

async function findParty(
  serviceId: string,
  user: Requester,
): Promise<Party | null> {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    select: {
      assignedOperatorProfileId: true,
      client: { select: { userId: true } },
      assignedOperator: { select: { userId: true } },
    },
  });
  if (!service) return null;
  const base = {
    clientUserId: service.client.userId,
    operatorProfileId: service.assignedOperatorProfileId,
  };
  if (user.role === 'CLIENT' && service.client.userId === user.id) {
    return { ...base, role: 'CLIENT' };
  }
  if (
    user.role === 'OPERATOR' &&
    service.assignedOperator?.userId === user.id
  ) {
    return { ...base, role: 'OPERATOR' };
  }
  return null;
}

type Db = Prisma.TransactionClient | typeof prisma;

interface PaidState {
  paymentId: string;
  attemptId: string | null;
  amount: number;
  currency: string;
  confirmedAt: Date;
}

async function readPaidState(
  db: Db,
  serviceId: string,
  lock: boolean,
): Promise<PaidState> {
  const [payment] = lock
    ? await db.$queryRaw<
        {
          id: string;
          status: string;
          commission: number;
          confirmedAt: Date | null;
          updatedAt: Date;
        }[]
      >`
        SELECT id, status::text AS status, commission, "confirmedAt", "updatedAt"
        FROM "Payment" WHERE "serviceId" = ${serviceId} FOR UPDATE`
    : await db.payment.findMany({
        where: { serviceId },
        select: {
          id: true,
          status: true,
          commission: true,
          confirmedAt: true,
          updatedAt: true,
        },
      });
  const service = await db.service.findUnique({
    where: { id: serviceId },
    select: { status: true },
  });
  if (
    service?.status !== ServiceStatus.ACTIVE ||
    payment?.status !== 'CONFIRMED'
  ) {
    throw new NotActiveError();
  }
  const attempt = await db.paymentAttempt.findFirst({
    where: { paymentId: payment.id, status: 'APPROVED' },
    orderBy: { createdAt: 'asc' },
    select: { id: true, receivedAmount: true, receivedCurrency: true },
  });
  return {
    paymentId: payment.id,
    attemptId: attempt?.id ?? null,
    amount: attempt?.receivedAmount ?? payment.commission,
    currency: attempt?.receivedCurrency ?? PAYMENT_CURRENCY,
    confirmedAt: payment.confirmedAt ?? payment.updatedAt,
  };
}

export async function previewCancellation(
  serviceId: string,
  user: Requester,
): Promise<RefundDecision | null> {
  const party = await findParty(serviceId, user);
  if (!party) return null;
  const paid = await readPaidState(prisma, serviceId, false);
  return refundDecision({
    role: party.role,
    confirmedAt: paid.confirmedAt,
    now: new Date(),
    amount: paid.amount,
  });
}

async function lockAccounts(
  tx: Prisma.TransactionClient,
  party: Party,
): Promise<void> {
  if (party.operatorProfileId) {
    await lockQuoteAccounts(tx, party.clientUserId, party.operatorProfileId);
  } else {
    await lockActiveAccount(tx, party.clientUserId);
  }
}

export interface PaidCancellation {
  service: Service;
  refundCase: RefundCase | null;
}

export async function cancelPaidService(
  serviceId: string,
  user: Requester,
  expectedRefund: RefundOutcome,
): Promise<PaidCancellation | null> {
  const party = await findParty(serviceId, user);
  if (!party) return null;

  const result = await prisma.$transaction(async (tx) => {
    await lockAccounts(tx, party);
    const paid = await readPaidState(tx, serviceId, true);
    const now = new Date();
    const decision = refundDecision({
      role: party.role,
      confirmedAt: paid.confirmedAt,
      now,
      amount: paid.amount,
    });
    if (decision.refund !== expectedRefund) {
      throw new RefundChangedError(decision);
    }
    const moved = await moveService(tx, {
      id: serviceId,
      from: ServiceStatus.ACTIVE,
      to: ServiceStatus.CANCELLED,
      actor: party.role,
      where: { assignedOperatorProfileId: party.operatorProfileId },
      data: { cancelledAt: now, cancelledBy: party.role },
    });
    if (!moved) throw new ConflictError('Service changed, try again');
    const refundCase =
      decision.refund === 'FULL'
        ? await tx.refundCase.create({
            data: {
              paymentId: paid.paymentId,
              attemptId: paid.attemptId,
              amount: paid.amount,
              currency: paid.currency,
              reason:
                party.role === 'OPERATOR'
                  ? 'OPERATOR_CANCELLED'
                  : 'CLIENT_CANCELLED',
              createdAt: now,
            },
          })
        : null;
    const service = await tx.service.findUniqueOrThrow({
      where: { id: serviceId },
    });
    return { service, refundCase };
  });

  if (result.refundCase) {
    log.info(
      {
        event: 'refund_case_opened',
        serviceId,
        paymentId: result.refundCase.paymentId,
        refundCaseId: result.refundCase.id,
        amount: result.refundCase.amount,
        reason: result.refundCase.reason,
      },
      'refund case opened',
    );
  }
  if (party.role === 'OPERATOR') {
    notifyClient(result.service, 'operator_cancelled');
  }
  return result;
}
