import { DEFAULT_CENTER, parseDefaultCenter } from '@destrabe/shared';
import type { LatLng } from '@destrabe/shared';

export type PermissionStatus = 'granted' | 'denied' | 'undetermined';

export type DeviceLocation = LatLng & { source: 'gps' | 'default' };

/** Centro por defecto de la app: `EXPO_PUBLIC_DEFAULT_CENTER` o Cartagena. */
export function defaultCenter(): LatLng {
  return parseDefaultCenter(process.env.EXPO_PUBLIC_DEFAULT_CENTER);
}

/** Dónde abre el selector: el GPS si existe, si no el centro por defecto. */
export function initialPickerCenter(
  gps: LatLng | null,
  fallback: LatLng = DEFAULT_CENTER,
): LatLng {
  return gps ?? fallback;
}

/** GPS solo con permiso y posición; si no, el centro por defecto. */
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

/** Tiempo máximo para leer el GPS antes de caer en el centro por defecto. */
export const GPS_TIMEOUT_MS = 8000;

/** Espera `promise` hasta `ms`; si vence o falla, devuelve null. */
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
  | { kind: 'local-only' }
  | {
      kind: 'send';
      payload: {
        lastLatitude: number;
        lastLongitude: number;
        available: boolean;
      };
    };

/**
 * Qué hacer al cambiar la disponibilidad. Activar exige ubicación; apagar no:
 * sin ubicación el operador nunca llegó a estar disponible en el servidor.
 */
export function availabilityRequest(
  position: { lat: number; lng: number } | null,
  available: boolean,
): AvailabilityRequest {
  if (!position) {
    return available ? { kind: 'needs-location' } : { kind: 'local-only' };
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

/** Distancia en línea recta entre dos puntos, en km (haversine). */
export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
