import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_CENTER } from '@destrabe/shared';
import {
  availabilityRequest,
  initialPickerCenter,
  locationFromPermission,
  nearbyEmptyMessage,
  withTimeout,
} from '../../app/src/lib/location';

const gps = { latitude: 10.42, longitude: -75.53 };

describe('initialPickerCenter', () => {
  it('usa el GPS si existe', () => {
    expect(initialPickerCenter(gps, DEFAULT_CENTER)).toEqual(gps);
  });

  it('usa el centro por defecto sin GPS', () => {
    expect(initialPickerCenter(null, DEFAULT_CENTER)).toEqual(DEFAULT_CENTER);
  });
});

describe('locationFromPermission', () => {
  it('con permiso y posición devuelve el GPS', () => {
    expect(locationFromPermission('granted', gps, DEFAULT_CENTER)).toEqual({
      source: 'gps',
      ...gps,
    });
  });

  it.each(['denied', 'undetermined'] as const)(
    'con permiso %s devuelve el centro por defecto',
    (status) => {
      expect(locationFromPermission(status, gps, DEFAULT_CENTER)).toEqual({
        source: 'default',
        ...DEFAULT_CENTER,
      });
    },
  );

  it('con permiso pero sin señal devuelve el centro por defecto', () => {
    expect(locationFromPermission('granted', null, DEFAULT_CENTER)).toEqual({
      source: 'default',
      ...DEFAULT_CENTER,
    });
  });
});

describe('withTimeout', () => {
  it('devuelve el valor si llega a tiempo', async () => {
    await expect(withTimeout(Promise.resolve(gps), 1000)).resolves.toEqual(gps);
  });

  it('devuelve null si la posición no llega en el tiempo máximo', async () => {
    vi.useFakeTimers();
    const never = new Promise<typeof gps>(() => {});
    const result = withTimeout(never, 8000);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(result).resolves.toBeNull();
    vi.useRealTimers();
  });

  it('devuelve null si la promesa falla', async () => {
    await expect(
      withTimeout(Promise.reject(new Error('x')), 1000),
    ).resolves.toBeNull();
  });
});

describe('availabilityRequest', () => {
  const pos = { lat: 10.42, lng: -75.53 };

  it('activar sin ubicación pide elegirla', () => {
    expect(availabilityRequest(null, true)).toEqual({ kind: 'needs-location' });
  });

  it('activar con ubicación envía coordenadas y disponible', () => {
    expect(availabilityRequest(pos, true)).toEqual({
      kind: 'send',
      payload: { lastLatitude: 10.42, lastLongitude: -75.53, available: true },
    });
  });

  it('apagar con ubicación envía disponible false', () => {
    expect(availabilityRequest(pos, false)).toEqual({
      kind: 'send',
      payload: { lastLatitude: 10.42, lastLongitude: -75.53, available: false },
    });
  });

  it('apagar sin ubicación no la exige ni envía nada', () => {
    expect(availabilityRequest(null, false)).toEqual({ kind: 'local-only' });
  });
});

describe('nearbyEmptyMessage', () => {
  it('sin punto elegido invita a elegirlo', () => {
    expect(nearbyEmptyMessage(null)).toBe(
      'Elige un punto en el mapa para buscar servicios',
    );
  });

  it('con punto y sin resultados dice que no hay servicios', () => {
    expect(nearbyEmptyMessage({ lat: 10.4, lng: -75.5 })).toBe(
      'No hay servicios cercanos en este momento',
    );
  });
});
