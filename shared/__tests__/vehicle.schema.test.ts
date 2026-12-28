import { describe, expect, it } from 'vitest';
import {
  VehicleType,
  VEHICLE_DESCRIPTION_MAX_LENGTH,
  createServiceSchema,
  createOperatorProfileSchema,
  updateOperatorProfileSchema,
  listServicesResponseSchema,
} from '../src';

const base = {
  type: 'BREAKDOWN',
  originLat: 10.4,
  originLng: -75.5,
  destLat: 10.5,
  destLng: -75.6,
};
const full = {
  ...base,
  vehicleType: 'CAR',
  vehicleDescription: 'Chevrolet Spark',
};

describe('vehículo en la solicitud', () => {
  it('acepta los 5 tipos', () => {
    expect(Object.values(VehicleType)).toEqual([
      'MOTORCYCLE',
      'CAR',
      'PICKUP_SUV',
      'VAN',
      'TRUCK_BUS',
    ]);
    for (const vehicleType of Object.values(VehicleType)) {
      expect(
        createServiceSchema.safeParse({ ...full, vehicleType }).success,
      ).toBe(true);
    }
  });

  it('exige el tipo y la marca y línea', () => {
    expect(createServiceSchema.safeParse(base).success).toBe(false);
    expect(
      createServiceSchema.safeParse({ ...full, vehicleType: undefined })
        .success,
    ).toBe(false);
    expect(
      createServiceSchema.safeParse({ ...full, vehicleDescription: undefined })
        .success,
    ).toBe(false);
    expect(
      createServiceSchema.safeParse({ ...full, vehicleType: 'BOAT' }).success,
    ).toBe(false);
  });

  it('recorta la marca y línea y rechaza solo espacios', () => {
    expect(
      createServiceSchema.parse({ ...full, vehicleDescription: '  Kia Rio ' })
        .vehicleDescription,
    ).toBe('Kia Rio');
    for (const vehicleDescription of ['', '   ', '\n\t']) {
      expect(
        createServiceSchema.safeParse({ ...full, vehicleDescription }).success,
      ).toBe(false);
    }
  });

  it('limita el largo', () => {
    const at = (n: number) => 'a'.repeat(n);
    expect(
      createServiceSchema.safeParse({
        ...full,
        vehicleDescription: at(VEHICLE_DESCRIPTION_MAX_LENGTH),
      }).success,
    ).toBe(true);
    expect(
      createServiceSchema.safeParse({
        ...full,
        vehicleDescription: at(VEHICLE_DESCRIPTION_MAX_LENGTH + 1),
      }).success,
    ).toBe(false);
  });

  it('la lista del cliente trae el vehículo, nulo en las anteriores', () => {
    const item = {
      id: 's1',
      type: 'BREAKDOWN',
      status: 'PENDING',
      originLat: 1,
      originLng: 2,
      destLat: null,
      destLng: null,
      description: null,
      expiresAt: '2026-12-01T00:00:00.000Z',
      createdAt: '2026-12-01T00:00:00.000Z',
      paymentDueAt: null,
    };
    const parse = (extra: object) =>
      listServicesResponseSchema.safeParse({
        items: [{ ...item, ...extra }],
        nextCursor: null,
      }).success;
    expect(parse({ vehicleType: 'CAR', vehicleDescription: 'Spark' })).toBe(
      true,
    );
    expect(parse({ vehicleType: null, vehicleDescription: null })).toBe(true);
    expect(parse({})).toBe(false);
  });
});

describe('vehículos que carga el operador', () => {
  const profile = { truckType: 'Grúa de plataforma', licensePlate: 'TKM482' };

  it('el perfil exige de 1 a 5 tipos válidos y sin repetir', () => {
    for (const vehicleTypes of [
      undefined,
      [],
      ['AVION'],
      ['CAR', 'CAR'],
      'CAR',
    ]) {
      expect(
        createOperatorProfileSchema.safeParse({ ...profile, vehicleTypes })
          .success,
      ).toBe(false);
    }
    const ok = createOperatorProfileSchema.safeParse({
      ...profile,
      vehicleTypes: ['CAR', 'PICKUP_SUV'],
    });
    expect(ok.success && ok.data.vehicleTypes).toEqual(['CAR', 'PICKUP_SUV']);
  });

  it('cambiar la lista solo admite vehicleTypes', () => {
    expect(
      updateOperatorProfileSchema.safeParse({ vehicleTypes: ['VAN'] }).success,
    ).toBe(true);
    for (const body of [
      {},
      { vehicleTypes: [] },
      { vehicleTypes: ['VAN'], truckType: 'Otra' },
    ]) {
      expect(updateOperatorProfileSchema.safeParse(body).success).toBe(false);
    }
  });
});
