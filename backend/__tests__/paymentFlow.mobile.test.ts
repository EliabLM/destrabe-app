import { describe, expect, it } from 'vitest';
import {
  canCompleteService,
  canSimulatePayment,
  paymentTarget,
} from '../../app/src/lib/paymentFlow';

describe('paymentTarget', () => {
  const active = { id: 's1', status: 'AWAITING_PAYMENT' };

  it('navega a pagar solo con servicio por confirmar y pago PENDING', () => {
    expect(
      paymentTarget({ ...active, payment: { id: 'p1', status: 'PENDING' } }),
    ).toEqual({ serviceId: 's1', paymentId: 'p1' });
  });

  it('no hay destino con otro estado de pago o de servicio', () => {
    expect(
      paymentTarget({ ...active, payment: { id: 'p1', status: 'CONFIRMED' } }),
    ).toBeNull();
    expect(
      paymentTarget({
        id: 's1',
        status: 'QUOTED',
        payment: { id: 'p1', status: 'PENDING' },
      }),
    ).toBeNull();
    expect(
      paymentTarget({
        id: 's1',
        status: 'ACTIVE',
        payment: { id: 'p1', status: 'PENDING' },
      }),
    ).toBeNull();
    expect(paymentTarget(active)).toBeNull();
    expect(paymentTarget({ ...active, payment: null })).toBeNull();
  });
});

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
