import type { Prisma } from '@prisma/client';
import { ServiceStatus } from '@destrabe/shared';
import { ConflictError } from '../lib/errors';

export type Actor = 'CLIENT' | 'OPERATOR' | 'ADMIN' | 'system';

export { ConflictError };

const TRANSITIONS: Record<
  ServiceStatus,
  Partial<Record<ServiceStatus, Actor[]>>
> = {
  [ServiceStatus.PENDING]: {
    [ServiceStatus.QUOTED]: ['system'],
    [ServiceStatus.CANCELLED]: ['CLIENT', 'system'],
  },
  [ServiceStatus.QUOTED]: {
    [ServiceStatus.AWAITING_PAYMENT]: ['system'],
    [ServiceStatus.CANCELLED]: ['CLIENT', 'system'],
  },
  [ServiceStatus.AWAITING_PAYMENT]: {
    [ServiceStatus.PENDING]: ['OPERATOR', 'system'],
    [ServiceStatus.QUOTED]: ['OPERATOR', 'system'],
    [ServiceStatus.ACTIVE]: ['system'],
    [ServiceStatus.CANCELLED]: ['CLIENT'],
  },
  [ServiceStatus.ACTIVE]: {
    [ServiceStatus.COMPLETED]: ['OPERATOR'],
    [ServiceStatus.CANCELLED]: ['CLIENT', 'OPERATOR'],
  },
  [ServiceStatus.COMPLETED]: {},
  [ServiceStatus.CANCELLED]: {},
};

export function canTransition(
  from: ServiceStatus,
  to: ServiceStatus,
  actor: Actor,
): boolean {
  const allowedActors = TRANSITIONS[from]?.[to];
  if (!allowedActors) return false;
  return allowedActors.includes(actor);
}

export function assertTransition(
  from: ServiceStatus,
  to: ServiceStatus,
  actor: Actor,
): void {
  if (!canTransition(from, to, actor)) {
    throw new ConflictError(
      `Cannot transition from ${from} to ${to} as ${actor}`,
    );
  }
}

export async function moveService(
  db: { service: Pick<Prisma.TransactionClient['service'], 'updateMany'> },
  move: {
    id: string;
    from: ServiceStatus;
    to: ServiceStatus;
    actor: Actor;
    where?: Prisma.ServiceWhereInput;
    data?: Prisma.ServiceUncheckedUpdateManyInput;
  },
): Promise<boolean> {
  assertTransition(move.from, move.to, move.actor);
  const { count } = await db.service.updateMany({
    where: { ...move.where, id: move.id, status: move.from },
    data: { ...move.data, status: move.to },
  });
  return count === 1;
}
