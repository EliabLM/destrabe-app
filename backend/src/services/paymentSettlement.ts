import type {
  PaymentAttempt,
  PaymentAttemptStatus,
  Prisma,
  RefundCase,
  RefundReason,
} from '@prisma/client';
import { ServiceStatus, type PaymentNotice } from '@destrabe/shared';
import { ConflictError } from '../lib/errors';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { lockActiveAccount, lockQuoteAccounts } from './accountDeletion';
import { reuseOrCreateAttempt } from './paymentAttempts';
import { AlreadyProcessedError, PaymentExpiredError } from './paymentGateway';
import { logRefundCaseOpened, openAttemptRefundCase } from './refundCases';
import { moveService } from './serviceMachine';
import { isPastDeadline } from './serviceRelease';

const log = logger.child({ module: 'payments' });

interface LockedPayment {
  id: string;
  serviceId: string;
  status: string;
  commission: number;
  dueAt: Date | null;
  awaitingPayment: boolean;
}

async function lockAccounts(
  tx: Prisma.TransactionClient,
  clientUserId: string,
  operatorProfileId: string | null,
): Promise<boolean> {
  try {
    if (!operatorProfileId) {
      await lockActiveAccount(tx, clientUserId);
      return false;
    }
    await lockQuoteAccounts(tx, clientUserId, operatorProfileId);
    return true;
  } catch (err) {
    if (err instanceof ConflictError) return false;
    throw err;
  }
}

async function lockPayment(
  tx: Prisma.TransactionClient,
  paymentId: string,
): Promise<LockedPayment | null> {
  const found = await tx.payment.findUnique({
    where: { id: paymentId },
    select: {
      service: {
        select: {
          assignedOperatorProfileId: true,
          client: { select: { userId: true } },
        },
      },
    },
  });
  if (!found) return null;
  const operatorProfileId = found.service.assignedOperatorProfileId;
  const accountsActive = await lockAccounts(
    tx,
    found.service.client.userId,
    operatorProfileId,
  );

  const [payment] = await tx.$queryRaw<
    Omit<LockedPayment, 'awaitingPayment'>[]
  >`
    SELECT id, "serviceId", status::text AS status, commission, "dueAt"
    FROM "Payment" WHERE id = ${paymentId} FOR UPDATE`;
  if (!payment) return null;
  const service = await tx.service.findUnique({
    where: { id: payment.serviceId },
    select: { status: true, assignedOperatorProfileId: true },
  });
  return {
    ...payment,
    awaitingPayment:
      accountsActive &&
      service?.status === ServiceStatus.AWAITING_PAYMENT &&
      service.assignedOperatorProfileId === operatorProfileId,
  };
}

async function openAttempt(
  tx: Prisma.TransactionClient,
  payment: LockedPayment | null,
): Promise<PaymentAttempt> {
  if (payment?.status !== 'PENDING') throw new AlreadyProcessedError();
  if (isPastDeadline(payment.dueAt)) throw new PaymentExpiredError();
  if (!payment.awaitingPayment) {
    throw new ConflictError('Service is not awaiting payment');
  }
  return reuseOrCreateAttempt(tx, payment);
}

export async function openPaymentAttempt(
  paymentId: string,
): Promise<{ attempt: PaymentAttempt; dueAt: Date }> {
  return prisma.$transaction(async (tx) => {
    const payment = await lockPayment(tx, paymentId);
    const attempt = await openAttempt(tx, payment);
    return { attempt, dueAt: payment!.dueAt! };
  });
}

function refundReasonFor(
  payment: LockedPayment,
  attempt: PaymentAttempt,
  notice: PaymentNotice,
): RefundReason | null {
  if (payment.status === 'CONFIRMED' || payment.status === 'REFUNDED') {
    return 'DUPLICATE';
  }
  if (
    notice.amount !== attempt.amount ||
    notice.currency !== attempt.currency
  ) {
    return 'AMOUNT_MISMATCH';
  }
  if (!payment.awaitingPayment) return 'SERVICE_CHANGED';
  if (
    attempt.status !== 'PENDING' ||
    payment.status !== 'PENDING' ||
    isPastDeadline(payment.dueAt)
  ) {
    return 'LATE';
  }
  return attempt.amount === payment.commission ? null : 'AMOUNT_MISMATCH';
}

interface Settlement {
  attempt: PaymentAttempt;
  changed: boolean;
  refundCase?: RefundCase;
  voidedAfterApproval?: boolean;
}

async function recordExtraCharge(
  tx: Prisma.TransactionClient,
  attempt: PaymentAttempt,
  notice: PaymentNotice,
): Promise<Settlement> {
  const reference = `${attempt.reference}:${notice.transactionId}`;
  const recorded = await tx.paymentAttempt.findUnique({ where: { reference } });
  if (recorded) return { attempt: recorded, changed: false };
  const extra = await tx.paymentAttempt.create({
    data: {
      paymentId: attempt.paymentId,
      reference,
      amount: notice.amount,
      currency: notice.currency,
      status: 'REFUND_PENDING',
      transactionId: notice.transactionId,
      receivedAmount: notice.amount,
      receivedCurrency: notice.currency,
      refundReason: 'DUPLICATE',
    },
  });
  const refundCase = await openAttemptRefundCase(tx, extra);
  return { attempt: extra, changed: true, refundCase };
}

async function applyNotice(
  tx: Prisma.TransactionClient,
  payment: LockedPayment,
  attempt: PaymentAttempt,
  notice: PaymentNotice,
): Promise<Settlement> {
  if (notice.status === 'FAILED') {
    if (attempt.status !== 'PENDING') {
      return {
        attempt,
        changed: false,
        voidedAfterApproval:
          (attempt.status === 'APPROVED' ||
            attempt.status === 'REFUND_PENDING') &&
          attempt.transactionId === notice.transactionId,
      };
    }
    if (payment.status === 'PENDING') {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED' },
      });
    }
    const declined = await tx.paymentAttempt.update({
      where: { id: attempt.id },
      data: { status: 'DECLINED', transactionId: notice.transactionId },
    });
    return { attempt: declined, changed: true };
  }

  if (attempt.status === 'APPROVED' || attempt.status === 'REFUND_PENDING') {
    return attempt.transactionId === notice.transactionId
      ? { attempt, changed: false }
      : recordExtraCharge(tx, attempt, notice);
  }

  let refundReason = refundReasonFor(payment, attempt, notice);
  if (!refundReason) {
    const activated = await moveService(tx, {
      id: payment.serviceId,
      from: ServiceStatus.AWAITING_PAYMENT,
      to: ServiceStatus.ACTIVE,
      actor: 'system',
    });
    if (activated) {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'CONFIRMED', confirmedAt: new Date() },
      });
    } else {
      refundReason = 'SERVICE_CHANGED';
    }
  }
  const charged = await tx.paymentAttempt.update({
    where: { id: attempt.id },
    data: {
      status: refundReason ? 'REFUND_PENDING' : 'APPROVED',
      refundReason,
      transactionId: notice.transactionId,
      receivedAmount: notice.amount,
      receivedCurrency: notice.currency,
    },
  });
  if (!refundReason) return { attempt: charged, changed: true };
  const refundCase = await openAttemptRefundCase(tx, charged);
  return { attempt: charged, changed: true, refundCase };
}

async function rejectReusedTransaction(
  tx: Prisma.TransactionClient,
  attempt: PaymentAttempt,
  notice: PaymentNotice,
): Promise<void> {
  const other = await tx.paymentAttempt.findFirst({
    where: {
      transactionId: notice.transactionId,
      id: { not: attempt.id },
      reference: { not: `${attempt.reference}:${notice.transactionId}` },
    },
    select: { id: true },
  });
  if (!other) return;
  log.warn(
    {
      event: 'payment_transaction_reused',
      attemptId: attempt.id,
      otherAttemptId: other.id,
      transactionId: notice.transactionId,
    },
    'transaction already recorded on another attempt',
  );
  throw new ConflictError(
    'Transaction already recorded on another attempt',
    'TRANSACTION_REUSED',
  );
}

export async function settleNotice(
  notice: PaymentNotice,
): Promise<PaymentAttemptStatus | null> {
  const settled = await prisma.$transaction(async (tx) => {
    const where = { reference: notice.reference };
    const found = await tx.paymentAttempt.findUnique({ where });
    const payment = found && (await lockPayment(tx, found.paymentId));
    if (!payment) return null;
    const attempt = await tx.paymentAttempt.findUniqueOrThrow({ where });
    await rejectReusedTransaction(tx, attempt, notice);
    const settlement = await applyNotice(tx, payment, attempt, notice);
    return { ...settlement, serviceId: payment.serviceId };
  });

  if (!settled) {
    log.warn(
      {
        event: 'payment_unknown_reference',
        reference: notice.reference,
        transactionId: notice.transactionId,
        status: notice.status,
        amount: notice.amount,
        currency: notice.currency,
      },
      'payment notice without attempt',
    );
    return null;
  }

  const { attempt, changed, refundCase, serviceId, voidedAfterApproval } =
    settled;
  if (voidedAfterApproval) {
    log.warn(
      {
        event: 'payment_voided_after_approval',
        serviceId,
        paymentId: attempt.paymentId,
        attemptId: attempt.id,
        attemptStatus: attempt.status,
        transactionId: attempt.transactionId,
      },
      'charged attempt reported as voided or declined',
    );
  }
  if (changed && attempt.status === 'REFUND_PENDING') {
    log.warn(
      {
        event: 'payment_refund_pending',
        serviceId,
        paymentId: attempt.paymentId,
        attemptId: attempt.id,
        amount: attempt.receivedAmount,
        currency: attempt.receivedCurrency,
        reason: attempt.refundReason,
      },
      'approved payment needs a refund',
    );
  }
  if (refundCase) logRefundCaseOpened(refundCase);
  return attempt.status;
}

export async function settleSimulatedPayment(
  paymentId: string,
  status: PaymentNotice['status'],
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const payment = await lockPayment(tx, paymentId);
    const attempt = await openAttempt(tx, payment);
    await applyNotice(tx, payment!, attempt, {
      reference: attempt.reference,
      transactionId: `stub-${attempt.reference}`,
      amount: attempt.amount,
      currency: attempt.currency,
      status,
    });
  });
}

export async function reopenFailedPayment(paymentId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const [payment] = await tx.$queryRaw<
      { status: string; serviceId: string; dueAt: Date | null }[]
    >`
      SELECT status::text AS status, "serviceId", "dueAt" FROM "Payment"
      WHERE id = ${paymentId} FOR UPDATE`;
    if (payment?.status !== 'FAILED') return false;
    if (isPastDeadline(payment.dueAt)) return false;
    const service = await tx.service.findUnique({
      where: { id: payment.serviceId },
      select: { status: true },
    });
    if (service?.status !== ServiceStatus.AWAITING_PAYMENT) return false;
    await tx.payment.update({
      where: { id: paymentId },
      data: { status: 'PENDING' },
    });
    return true;
  });
}
