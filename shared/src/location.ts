import {
  LATITUDE_MAX,
  LATITUDE_MIN,
  LONGITUDE_MAX,
  LONGITUDE_MIN,
} from './schemas/inputBounds.schema';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export const DEFAULT_CENTER: LatLng = { latitude: 10.391, longitude: -75.479 };

export function parseDefaultCenter(raw: string | undefined): LatLng {
  if (!raw) return DEFAULT_CENTER;
  const parts = raw.split(',').map((p) => p.trim());
  if (parts.length !== 2 || parts.some((p) => p === '')) return DEFAULT_CENTER;
  const latitude = Number(parts[0]);
  const longitude = Number(parts[1]);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < LATITUDE_MIN ||
    latitude > LATITUDE_MAX ||
    longitude < LONGITUDE_MIN ||
    longitude > LONGITUDE_MAX
  ) {
    return DEFAULT_CENTER;
  }
  return { latitude, longitude };
}
