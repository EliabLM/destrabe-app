import type { OperatorServiceItem } from '@destrabe/shared';
import type { ServiceItem } from '../stores/servicesStore';
import { getMe } from './apiMe';
import { listOperatorServices } from './apiOperatorServices';
import { getService } from './apiServices';
import { distanceKm } from './location';

export interface Active {
  service: OperatorServiceItem;
  payment: ServiceItem['payment'];
  distanceKm: number | null;
}

export type Ending = 'released' | 'cancelled';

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

export async function loadActive(): Promise<Active | null> {
  const services = await listOperatorServices();
  const service =
    services.find((item) => item.status === 'ACTIVE') ??
    services.find((item) => item.status === 'AWAITING_PAYMENT');
  if (!service) return null;
  const [{ payment }, distance] = await Promise.all([
    getService(service.id),
    service.status === 'AWAITING_PAYMENT' ? distanceTo(service) : null,
  ]);
  return { service, payment, distanceKm: distance };
}

export async function checkWaiting(
  active: Active,
): Promise<Active | Ending | null> {
  let current: ServiceItem;
  try {
    current = await getService(active.service.id);
  } catch (err: unknown) {
    const status = (err as { response?: { status?: number } }).response?.status;
    if (status === 404) return 'released';
    throw err;
  }
  switch (current.status) {
    case 'AWAITING_PAYMENT':
      return { ...active, payment: current.payment };
    case 'PENDING':
    case 'QUOTED':
      return 'released';
    case 'CANCELLED':
      return 'cancelled';
    default:
      return loadActive();
  }
}
