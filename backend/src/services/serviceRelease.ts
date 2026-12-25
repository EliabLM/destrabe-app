import { ServiceStatus } from '@destrabe/shared';
import { env } from '../lib/env';
import { prisma } from '../lib/prisma';
import { closeOpenAttempts } from './paymentAttempts';
import { moveService, type Actor } from './serviceMachine';

export const PAYMENT_DEADLINE_MINUTES = 10;

export function paymentDeadline(from = new Date()): Date {
  return new Date(from.getTime() + PAYMENT_DEADLINE_MINUTES * 60 * 1000);
}

export function isPastDeadline(
  dueAt: Date | null | undefined,
  now = new Date(),
): boolean {
  return !dueAt || dueAt.getTime() <= now.getTime();
}

export interface ReleaseOptions {
  actor: Extract<Actor, 'OPERATOR' | 'system'>;
  now?: Date;
  dueOnly?: boolean;
  operatorProfileId?: string;
}

export interface ReleasedService {
  id: string;
  status: ServiceStatus.PENDING | ServiceStatus.QUOTED;
  clientProfileId: string;
}

export async function releaseUnpaidService(
  serviceId: string,
  {
    actor,
    now = new Date(),
    dueOnly = false,
    operatorProfileId,
  }: ReleaseOptions,
): Promise<ReleasedService | null> {
  return prisma.$transaction(async (tx) => {
    const [payment] = await tx.$queryRaw<
      { id: string; status: string; dueAt: Date | null }[]
    >`
      SELECT id, status::text AS status, "dueAt" FROM "Payment"
      WHERE "serviceId" = ${serviceId} FOR UPDATE`;
    if (
      !payment ||
      (payment.status !== 'PENDING' && payment.status !== 'FAILED')
    ) {
      return null;
    }
    if (dueOnly && !isPastDeadline(payment.dueAt, now)) return null;

    const service = await tx.service.findUnique({
      where: { id: serviceId },
      select: {
        status: true,
        clientProfileId: true,
        assignedOperatorProfileId: true,
      },
    });
    if (service?.status !== ServiceStatus.AWAITING_PAYMENT) return null;
    const released = service.assignedOperatorProfileId;
    if (operatorProfileId !== undefined && released !== operatorProfileId) {
      return null;
    }

    const others = await tx.quote.count({
      where: {
        serviceId,
        ...(released ? { operatorProfileId: { not: released } } : {}),
      },
    });
    const status = others > 0 ? ServiceStatus.QUOTED : ServiceStatus.PENDING;

    const moved = await moveService(tx, {
      id: serviceId,
      from: ServiceStatus.AWAITING_PAYMENT,
      to: status,
      actor,
      data: {
        assignedOperatorProfileId: null,
        acceptedQuoteId: null,
        expiresAt: new Date(
          now.getTime() + env.SERVICE_TIMEOUT_MINUTES * 60 * 1000,
        ),
      },
    });
    if (!moved) return null;

    await tx.payment.update({
      where: { id: payment.id },
      data: { status: 'FAILED' },
    });
    await closeOpenAttempts(tx, serviceId);
    if (released) {
      await tx.quote.deleteMany({
        where: { serviceId, operatorProfileId: released },
      });
    }
    return { id: serviceId, status, clientProfileId: service.clientProfileId };
  });
}
