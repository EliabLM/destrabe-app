import { describe, it, expect } from 'vitest';
import { calculateCommission } from '../src/services/commission';

describe('calculateCommission (REQ-003)', () => {
  it('calculates 10% commission on 5000 → 500/4500', () => {
    const result = calculateCommission(5000, 10);
    expect(result.commission).toBe(500);
    expect(result.operatorAmount).toBe(4500);
  });

  it('calculates 0% commission on 5000 → 0/5000', () => {
    const result = calculateCommission(5000, 0);
    expect(result.commission).toBe(0);
    expect(result.operatorAmount).toBe(5000);
  });

  it('calculates 100% commission on 5000 → 5000/0', () => {
    const result = calculateCommission(5000, 100);
    expect(result.commission).toBe(5000);
    expect(result.operatorAmount).toBe(0);
  });

  it('rounds fractional commission correctly', () => {
    const result = calculateCommission(100, 33);
    expect(result.commission).toBe(33);
    expect(result.operatorAmount).toBe(67);
  });

  it('10 % de 50.000 COP → 5.000 de comisión y 45.000 para el operador', () => {
    expect(calculateCommission(50000, 10)).toEqual({
      commission: 5000,
      operatorAmount: 45000,
    });
  });

  it('redondea a pesos enteros: 10 % de 12.345 → 1.235 / 11.110', () => {
    expect(calculateCommission(12345, 10)).toEqual({
      commission: 1235,
      operatorAmount: 11110,
    });
  });

  it('rechaza importes decimales o negativos y tasas fuera de 0..100', () => {
    expect(() => calculateCommission(100.5, 10)).toThrow(RangeError);
    expect(() => calculateCommission(-100, 10)).toThrow(RangeError);
    expect(() => calculateCommission(100, 10.5)).toThrow(RangeError);
    expect(() => calculateCommission(100, 101)).toThrow(RangeError);
  });

  it('rounds .5 up correctly', () => {
    const result = calculateCommission(10, 25);
    expect(result.commission).toBe(3);
    expect(result.operatorAmount).toBe(7);
  });
});
