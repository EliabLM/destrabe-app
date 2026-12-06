import { describe, expect, it } from 'vitest';
import { DEFAULT_CENTER } from '@destrabe/shared';
import {
  initialPickerCenter,
  locationFromPermission,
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
