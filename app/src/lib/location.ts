import { DEFAULT_CENTER, parseDefaultCenter } from '@destrabe/shared';
import type { LatLng } from '@destrabe/shared';

export type PermissionStatus = 'granted' | 'denied' | 'undetermined';

export type DeviceLocation = LatLng & { source: 'gps' | 'default' };

export function defaultCenter(): LatLng {
  return parseDefaultCenter(process.env.EXPO_PUBLIC_DEFAULT_CENTER);
}

export function initialPickerCenter(
  gps: LatLng | null,
  fallback: LatLng = DEFAULT_CENTER,
): LatLng {
  return gps ?? fallback;
}

export function locationFromPermission(
  status: PermissionStatus,
  position: LatLng | null,
  fallback: LatLng = DEFAULT_CENTER,
): DeviceLocation {
  if (status === 'granted' && position) {
    return {
      source: 'gps',
      latitude: position.latitude,
      longitude: position.longitude,
    };
  }
  return { source: 'default', ...fallback };
}

export const GPS_TIMEOUT_MS = 8000;

export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

export type AvailabilityRequest =
  | { kind: 'needs-location' }
  | {
      kind: 'send';
      payload:
        | { available: false }
        | {
            lastLatitude: number;
            lastLongitude: number;
            available: boolean;
          };
    };

export function availabilityRequest(
  position: { lat: number; lng: number } | null,
  available: boolean,
): AvailabilityRequest {
  if (!position) {
    return available
      ? { kind: 'needs-location' }
      : { kind: 'send', payload: { available: false } };
  }
  return {
    kind: 'send',
    payload: {
      lastLatitude: position.lat,
      lastLongitude: position.lng,
      available,
    },
  };
}

export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
