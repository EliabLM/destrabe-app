import { describe, expect, it } from 'vitest';
import { createServiceSchema } from '../src';

const base = {
  type: 'BREAKDOWN',
  originLat: 10.391,
  originLng: -75.479,
  destLat: 10.4,
  destLng: -75.5,
  vehicleType: 'CAR',
  vehicleDescription: 'Chevrolet Spark',
};

describe('REQ-PR-001: referencia opcional de hasta 80 caracteres', () => {
  it('acepta las dos referencias', () => {
    const res = createServiceSchema.safeParse({
      ...base,
      originReference: 'Frente a la bomba Terpel',
      destReference: 'Taller Los Hermanos',
    });

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      originReference: 'Frente a la bomba Terpel',
      destReference: 'Taller Los Hermanos',
    });
  });

  it('acepta una solicitud sin referencias', () => {
    expect(createServiceSchema.safeParse(base).success).toBe(true);
  });

  it('acepta 80 caracteres y rechaza 81', () => {
    const ok = createServiceSchema.safeParse({
      ...base,
      originReference: 'a'.repeat(80),
    });
    const long = createServiceSchema.safeParse({
      ...base,
      destReference: 'a'.repeat(81),
    });

    expect(ok.success).toBe(true);
    expect(long.success).toBe(false);
  });

  it('recorta los espacios y descarta el texto vacío', () => {
    const res = createServiceSchema.safeParse({
      ...base,
      originReference: '  Frente a la bomba  ',
      destReference: '   ',
    });

    expect(res.data?.originReference).toBe('Frente a la bomba');
    expect(res.data?.destReference).toBeUndefined();
  });
});
