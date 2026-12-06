import { useCallback, useEffect, useState } from 'react';
import * as Location from 'expo-location';
import {
  GPS_TIMEOUT_MS,
  defaultCenter,
  locationFromPermission,
  withTimeout,
} from './location';
import type { DeviceLocation, PermissionStatus } from './location';

/**
 * Pide el permiso "mientras se usa la app" y lee la posición una vez.
 * Sin permiso o sin señal devuelve el centro por defecto (`source: 'default'`).
 */
export function useDeviceLocation(enabled = true): {
  location: DeviceLocation | null;
  loading: boolean;
  refresh: () => Promise<void>;
} {
  const [location, setLocation] = useState<DeviceLocation | null>(null);
  const [loading, setLoading] = useState(enabled);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    let status: PermissionStatus = 'denied';
    let position: { latitude: number; longitude: number } | null = null;
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      status = perm.granted ? 'granted' : 'denied';
      if (perm.granted) {
        const pos =
          (await Location.getLastKnownPositionAsync()) ??
          (await withTimeout(
            Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            }),
            GPS_TIMEOUT_MS,
          ));
        position = pos
          ? { latitude: pos.coords.latitude, longitude: pos.coords.longitude }
          : null;
      }
    } catch {
      position = null;
    }
    setLocation(locationFromPermission(status, position, defaultCenter()));
    setLoading(false);
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { location, loading, refresh };
}
