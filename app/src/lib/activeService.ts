import type { OperatorServiceItem } from '@destrabe/shared';
import type { ServiceItem } from '../stores/servicesStore';
import { getMe } from './apiMe';
import {
  getAssignedService,
  listOperatorServices,
  type AssignedService,
  type NoShowReport,
} from './apiOperatorServices';
import { distanceKm } from './location';
import { secureStorage } from './secureStorage';
import { serverNow } from './serverClock';

const NOTICE_MS = 24 * 60 * 60 * 1000;

export interface Active {
  service: OperatorServiceItem;
  payment: ServiceItem['payment'];
  distanceKm: number | null;
  references: { origin: string | null; dest: string | null };
}

function referencesOf(service: AssignedService): Active['references'] {
  return {
    origin: service.originReference ?? null,
    dest: service.destReference ?? null,
  };
}

type CancelledService = Pick<AssignedService, 'id' | 'type' | 'createdAt'>;

export type Ending =
  | { kind: 'released' | 'completed' }
  | {
      kind: 'unpaidCancelled' | 'operatorCancelled' | 'clientCancelled';
      service: CancelledService;
    }
  | { kind: 'reported'; service: CancelledService; report: NoShowReport };

export type Current = Active | Ending | null;

async function distanceTo(service: OperatorServiceItem) {
  const profile = await getMe().then(
    (me) => me.operatorProfile,
    () => null,
  );
  if (profile?.lastLatitude == null || profile.lastLongitude == null) {
    return null;
  }
  return distanceKm(
    { latitude: profile.lastLatitude, longitude: profile.lastLongitude },
    { latitude: service.originLat, longitude: service.originLng },
  );
}

function endingOf(service: AssignedService): Ending {
  if (service.noShowReport) {
    return { kind: 'reported', service, report: service.noShowReport };
  }
  if (service.cancelledBy === 'OPERATOR') {
    return { kind: 'operatorCancelled', service };
  }
  return {
    kind: service.cancelledBy ? 'clientCancelled' : 'unpaidCancelled',
    service,
  };
}

async function unseenCancellation(
  services: OperatorServiceItem[],
): Promise<Ending | null> {
  const last = services.find(
    ({ status, payment }) =>
      status === 'CANCELLED' &&
      (payment?.status === 'CONFIRMED' || payment?.status === 'REFUNDED'),
  );
  if (!last || (await secureStorage.getSeenCancellation()) === last.id) {
    return null;
  }
  const service = await getAssignedService(last.id);
  const ending = endingOf(service);
  const recent =
    serverNow() - Date.parse(service.cancelledAt ?? '') < NOTICE_MS;
  const byClient =
    ending.kind === 'clientCancelled' || ending.kind === 'reported';
  return recent && byClient ? ending : null;
}

export async function loadActive(): Promise<Current> {
  const services = await listOperatorServices();
  const service =
    services.find((item) => item.status === 'ACTIVE') ??
    services.find((item) => item.status === 'AWAITING_PAYMENT');
  if (!service) return unseenCancellation(services);
  const [assigned, distance] = await Promise.all([
    getAssignedService(service.id),
    service.status === 'AWAITING_PAYMENT' ? distanceTo(service) : null,
  ]);
  return {
    service,
    payment: assigned.payment,
    distanceKm: distance,
    references: referencesOf(assigned),
  };
}

export async function checkActive(active: Active): Promise<Current> {
  const waiting = active.service.status === 'AWAITING_PAYMENT';
  let current: AssignedService;
  try {
    current = await getAssignedService(active.service.id);
  } catch (err: unknown) {
    const status = (err as { response?: { status?: number } }).response?.status;
    if (status === 404 && waiting) return { kind: 'released' };
    throw err;
  }
  switch (current.status) {
    case active.service.status:
      return {
        ...active,
        payment: current.payment,
        references: referencesOf(current),
      };
    case 'PENDING':
    case 'QUOTED':
      return { kind: 'released' };
    case 'CANCELLED':
      return endingOf(current);
    case 'COMPLETED':
      return { kind: 'completed' };
    default:
      return loadActive();
  }
}
