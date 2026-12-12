import { ServiceStatus } from '@destrabe/shared';

const COORD_DECIMALS = 3;
const COORD_FACTOR = 10 ** COORD_DECIMALS;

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

export interface ServicePreviewSource {
  id: string;
  type: string;
  status: string;
  description: string | null;
  originLat: number;
  originLng: number;
  destLat: number | null;
  destLng: number | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export function toOperatorPreview(service: ServicePreviewSource) {
  return {
    id: service.id,
    type: service.type,
    status: service.status,
    description: service.description,
    originLat: roundCoord(service.originLat),
    originLng: roundCoord(service.originLng),
    destLat: roundCoord(service.destLat),
    destLng: roundCoord(service.destLng),
    expiresAt: service.expiresAt,
    createdAt: service.createdAt,
    updatedAt: service.updatedAt,
  };
}
