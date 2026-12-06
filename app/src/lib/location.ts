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
