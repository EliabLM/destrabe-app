import { ServiceStatus } from '@destrabe/shared';
import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';
import { notifyClient } from '../lib/notifications';
import { canTransition } from '../services/serviceMachine';
import { openMissingRefundCases } from '../services/refundCases';
import { releaseUnpaidService } from '../services/serviceRelease';
import { startPeriodicJob, type PeriodicJob } from './periodic';

const log = logger.child({ module: 'serviceExpiry' });

export const SERVICE_EXPIRY_LOCK_KEY = 707_001;

const EXPIRABLE = [ServiceStatus.PENDING, ServiceStatus.QUOTED] as const;

for (const from of EXPIRABLE) {
  if (!canTransition(from, ServiceStatus.CANCELLED, 'system')) {
    throw new Error(`FSM: system cannot cancel ${from} services`);
  }
}

interface ExpiredRow {
  id: string;
  clientProfileId: string;
}

export async function expireOverdueServices(): Promise<number> {
  const expired = await prisma.$transaction(async (tx) => {
    const [{ locked }] = await tx.$queryRaw<Array<{ locked: boolean }>>`
      SELECT pg_try_advisory_xact_lock(${SERVICE_EXPIRY_LOCK_KEY}::bigint) AS locked
    `;
    if (!locked) return [];
    return tx.$queryRaw<ExpiredRow[]>`
      UPDATE "Service"
      SET status = 'CANCELLED'::"ServiceStatus", "updatedAt" = NOW()
      WHERE status IN ('PENDING'::"ServiceStatus", 'QUOTED'::"ServiceStatus")
        AND "expiresAt" < NOW()
      RETURNING id, "clientProfileId"
    `;
  });

  for (const service of expired) notifyClient(service, 'expired');
  return expired.length;
}

export async function releaseOverdueServices(
  now: Date = new Date(),
): Promise<number> {
  const due = await prisma.$queryRaw<{ serviceId: string }[]>`
    SELECT p."serviceId" FROM "Payment" AS p
    JOIN "Service" AS s ON s.id = p."serviceId"
    WHERE s.status = 'AWAITING_PAYMENT'::"ServiceStatus"
      AND p.status IN ('PENDING'::"PaymentStatus", 'FAILED'::"PaymentStatus")
      AND (p."dueAt" IS NULL OR p."dueAt" <= ${now})
  `;

  let released = 0;
  for (const { serviceId } of due) {
    const service = await releaseUnpaidService(serviceId, {
      actor: 'system',
      now,
      dueOnly: true,
    });
    if (!service) continue;
    released += 1;
    notifyClient(service, 'payment_expired');
  }
  return released;
}

export async function sweepServices(): Promise<void> {
  await releaseOverdueServices();
  await expireOverdueServices();
  await openMissingRefundCases();
}

export type ServiceExpirySweeper = PeriodicJob;

export function startServiceExpirySweeper(
  intervalMs: number,
  run: () => Promise<unknown> = sweepServices,
): ServiceExpirySweeper {
  return startPeriodicJob(
    intervalMs,
    run,
    log,
    'service_expiry_failed',
    'expiry sweep failed',
  );
}
