import { ServiceStatus } from '@destrabe/shared';

export type Actor = 'CLIENT' | 'OPERATOR' | 'ADMIN' | 'system';

export class ConflictError extends Error {
  status = 409;
  code = 'INVALID_TRANSITION' as const;

  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

const TRANSITIONS: Record<
  ServiceStatus,
  Partial<Record<ServiceStatus, Actor[]>>
> = {
  [ServiceStatus.PENDING]: {
    [ServiceStatus.QUOTED]: ['system'],
    [ServiceStatus.CANCELLED]: ['CLIENT', 'system'],
  },
  [ServiceStatus.QUOTED]: {
    [ServiceStatus.ACTIVE]: ['system'],
    [ServiceStatus.CANCELLED]: ['CLIENT', 'system'],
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
