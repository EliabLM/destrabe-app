import {
  PaymentStatus,
  ServiceStatus,
  UserRole,
  type ServicePhotoRef,
} from '@destrabe/shared';
import { operatorPhotoVersion } from './operatorPhoto';
import { isPastDeadline } from './serviceRelease';

const COORD_DECIMALS = 3;
export const COORD_FACTOR = 10 ** COORD_DECIMALS;

export function roundCoord(value: number): number;
export function roundCoord(value: number | null): number | null;
export function roundCoord(value: number | null): number | null {
  if (value === null) return null;
  return Math.round(value * COORD_FACTOR) / COORD_FACTOR;
}

export function isOpenForQuotes(
  service: { status: string; expiresAt: Date },
  now: Date = new Date(),
): boolean {
  return (
    (service.status === ServiceStatus.PENDING ||
      service.status === ServiceStatus.QUOTED) &&
    service.expiresAt.getTime() > now.getTime()
  );
}

export interface PhotoViewer {
  role: string;
  isOwner: boolean;
  operatorProfileId: string | null;
  receives: boolean;
}

export function canSeePhotos(
  service: {
    status: string;
    expiresAt: Date;
    assignedOperatorProfileId: string | null;
  },
  viewer: PhotoViewer,
  now: Date = new Date(),
): boolean {
  if (viewer.isOwner || viewer.role === UserRole.ADMIN) return true;
  if (viewer.role !== UserRole.OPERATOR) return false;
  const assigned =
    viewer.operatorProfileId !== null &&
    service.assignedOperatorProfileId === viewer.operatorProfileId;
  if (assigned) return service.status !== ServiceStatus.CANCELLED;
  return viewer.receives && isOpenForQuotes(service, now);
}

export interface ServicePreviewSource {
  id: string;
  type: string;
  status: string;
  description: string | null;
  vehicleType: string | null;
  vehicleDescription: string | null;
  originLat: number;
  originLng: number;
  destLat: number | null;
  destLng: number | null;
  distanceMeters: number | null;
  distanceKind: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export function toOperatorPreview(
  service: ServicePreviewSource,
  photos: ServicePhotoRef[],
) {
  return {
    id: service.id,
    type: service.type,
    status: service.status,
    description: service.description,
    vehicleType: service.vehicleType,
    vehicleDescription: service.vehicleDescription,
    originLat: roundCoord(service.originLat),
    originLng: roundCoord(service.originLng),
    destLat: roundCoord(service.destLat),
    destLng: roundCoord(service.destLng),
    distanceMeters: service.distanceMeters,
    distanceKind: service.distanceKind,
    expiresAt: service.expiresAt,
    createdAt: service.createdAt,
    updatedAt: service.updatedAt,
    photos,
  };
}

export function isReservePaid(
  payment: { status: string } | null | undefined,
): boolean {
  return payment?.status === PaymentStatus.CONFIRMED;
}

export function seesClientData(service: {
  status: string;
  payment?: { status: string } | null;
}): boolean {
  return (
    service.status !== ServiceStatus.CANCELLED && isReservePaid(service.payment)
  );
}

export function toOperatorCancelledView(
  service: ServicePreviewSource & {
    cancelledAt: Date | null;
    cancelledBy: string | null;
  },
) {
  return {
    ...toOperatorPreview(service, []),
    cancelledAt: service.cancelledAt,
    cancelledBy: service.cancelledBy,
  };
}

export interface OperatorListSource {
  status: string;
  vehicleType: string | null;
  vehicleDescription: string | null;
  originLat: number;
  originLng: number;
  originAddress: string | null;
  destLat: number | null;
  destLng: number | null;
  destAddress: string | null;
  client: { user: { name: string | null; phoneNumber: string | null } };
  payment: { status: string } | null;
}

export function maskListItem<T extends OperatorListSource>(item: T): T {
  if (seesClientData(item)) return item;
  return {
    ...item,
    originLat: roundCoord(item.originLat),
    originLng: roundCoord(item.originLng),
    originAddress: null,
    destLat: roundCoord(item.destLat),
    destLng: roundCoord(item.destLng),
    destAddress: null,
    client: { user: { name: null, phoneNumber: null } },
  };
}

export interface RefundPendingAttempt {
  receivedAmount: number | null;
  updatedAt: Date;
}

export function toClientRefund(
  attempts: RefundPendingAttempt[],
  dueAt: Date | null | undefined,
): { amount: number; late: boolean } | null {
  if (attempts.length === 0) return null;
  return {
    amount: attempts.reduce((sum, a) => sum + (a.receivedAmount ?? 0), 0),
    late: attempts.every((a) => isPastDeadline(dueAt, a.updatedAt)),
  };
}

export interface ClientOperatorSource {
  id: string;
  photoKey: string | null;
  truckType: string;
  licensePlate: string;
  user: { name: string | null; phoneNumber: string | null };
}

export function toClientOperatorView(
  operator: ClientOperatorSource | null,
  payment: { status: string } | null | undefined,
  photosAvailable = false,
) {
  if (!operator) return null;
  const hasPhoto = photosAvailable && operator.photoKey !== null;
  const photoVersion = operatorPhotoVersion(operator, photosAvailable);
  if (!isReservePaid(payment)) {
    return {
      id: operator.id,
      truckType: operator.truckType,
      hasPhoto,
      photoVersion,
    };
  }
  return {
    id: operator.id,
    hasPhoto,
    photoVersion,
    name: operator.user.name,
    truckType: operator.truckType,
    phoneNumber: operator.user.phoneNumber,
    licensePlate: operator.licensePlate,
  };
}
