import { describe, expect, it } from 'vitest';
import { COLOMBIA_ONLY_MESSAGE, createServiceSchema } from '../src';

const pickup = {
  originLat: 10.391,
  originLng: -75.479,
  vehicleType: 'CAR',
  vehicleDescription: 'Chevrolet Spark',
};
const dest = { destLat: 10.4, destLng: -75.5 };

describe('REQ-MU-001: el destino es obligatorio', () => {
  it.each(['BREAKDOWN', 'TRANSFER'])('acepta %s con destino', (type) => {
    expect(
      createServiceSchema.safeParse({ type, ...pickup, ...dest }).success,
    ).toBe(true);
  });

  it.each(['BREAKDOWN', 'TRANSFER'])('rechaza %s sin destino', (type) => {
    const res = createServiceSchema.safeParse({ type, ...pickup });

    expect(res.success).toBe(false);
  });

  it('rechaza un destino a medias', () => {
    const base = { type: 'BREAKDOWN', ...pickup };

    expect(
      createServiceSchema.safeParse({ ...base, destLat: 10.4 }).success,
    ).toBe(false);
    expect(
      createServiceSchema.safeParse({ ...base, destLng: -75.5 }).success,
    ).toBe(false);
  });

  it('rechaza un destino fuera de Colombia', () => {
    const res = createServiceSchema.safeParse({
      type: 'BREAKDOWN',
      ...pickup,
      destLat: -33.44,
      destLng: -70.66,
    });

    expect(res.success).toBe(false);
    expect(JSON.stringify(res.error?.issues)).toContain(COLOMBIA_ONLY_MESSAGE);
  });
});
