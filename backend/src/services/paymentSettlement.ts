import { ServiceStatus } from '@destrabe/shared';
import { ConflictError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { lockQuoteAccounts } from './accountDeletion';
import { moveService } from './serviceMachine';
import { isPastDeadline } from './serviceRelease';

export async function settlePendingPayment(
  paymentId: string,
  status: 'CONFIRMED' | 'FAILED',
): Promise<boolean> {
  if (status === 'FAILED') {
    const { count } = await prisma.payment.updateMany({
      where: { id: paymentId, status: 'PENDING' },
      data: { status },
    });
    return count === 1;
  }

  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      select: {
        serviceId: true,
        service: {
          select: {
            assignedOperatorProfileId: true,
            client: { select: { userId: true } },
          },
        },
      },
    });
    if (!payment) return false;
    const operatorProfileId = payment.service.assignedOperatorProfileId;
    if (!operatorProfileId) {
      throw new ConflictError('Service has no assigned operator');
    }
    await lockQuoteAccounts(
      tx,
      payment.service.client.userId,
      operatorProfileId,
    );
    const { count } = await tx.payment.updateMany({
      where: { id: paymentId, status: 'PENDING', dueAt: { gt: new Date() } },
      data: { status },
    });
    if (count !== 1) return false;
    const activated = await moveService(tx, {
      id: payment.serviceId,
      from: ServiceStatus.AWAITING_PAYMENT,
      to: ServiceStatus.ACTIVE,
      actor: 'system',
    });
    if (!activated) {
      throw new ConflictError('Service is not awaiting payment');
    }
    return true;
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
