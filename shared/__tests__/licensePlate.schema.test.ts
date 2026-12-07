import { describe, expect, it } from 'vitest';
import { createOperatorProfileSchema } from '../src';

// #25 — la placa se normaliza (mayúsculas, sin espacios ni guiones) y debe
// tener formato colombiano: AAA123 (carro) o AAA12B (moto).

const parse = (licensePlate: string) =>
  createOperatorProfileSchema.safeParse({ truckType: 'grúa', licensePlate });

describe('licensePlate', () => {
  it.each([
    [' abc-123 ', 'ABC123'],
    ['ABC 123', 'ABC123'],
    ['xyz12a', 'XYZ12A'],
    ['ABC123', 'ABC123'],
  ])('normaliza %j a %s', (input, expected) => {
    const r = parse(input);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.licensePlate).toBe(expected);
  });

  it.each(['12345', 'AB1234', 'ABCD12', 'ABC12', '', '   ', 'ABC-1234'])(
    'rechaza %j',
    (input) => {
      expect(parse(input).success).toBe(false);
    },
  );
});
