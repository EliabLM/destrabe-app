import { describe, expect, it } from 'vitest';
import {
  canCompleteService,
  canSimulatePayment,
} from '../../app/src/lib/paymentFlow';

describe('canSimulatePayment', () => {
  it('exige el flag pagoSimulado y pago PENDING', () => {
    expect(canSimulatePayment(['pagoSimulado'], 'PENDING')).toBe(true);
    expect(canSimulatePayment([], 'PENDING')).toBe(false);
    expect(canSimulatePayment(['pagoSimulado'], 'CONFIRMED')).toBe(false);
    expect(canSimulatePayment(['ubicacionGps'], 'PENDING')).toBe(false);
  });
});

describe('canCompleteService', () => {
  it('solo con pago CONFIRMED', () => {
    expect(canCompleteService({ status: 'CONFIRMED' })).toBe(true);
    expect(canCompleteService({ status: 'PENDING' })).toBe(false);
    expect(canCompleteService({ status: 'FAILED' })).toBe(false);
    expect(canCompleteService(null)).toBe(false);
  });
});
