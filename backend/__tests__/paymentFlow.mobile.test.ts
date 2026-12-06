import { describe, expect, it } from 'vitest';
import {
  canCompleteService,
  canSimulatePayment,
  formatCop,
  paymentTarget,
} from '../../app/src/lib/paymentFlow';

describe('formatCop', () => {
  it('muestra pesos enteros con separador de miles', () => {
    expect(formatCop(50000)).toBe('$ 50.000');
    expect(formatCop(1234567)).toBe('$ 1.234.567');
    expect(formatCop(999)).toBe('$ 999');
    expect(formatCop(0)).toBe('$ 0');
  });

  it('redondea importes no enteros y conserva el signo', () => {
    expect(formatCop(1500.6)).toBe('$ 1.501');
    expect(formatCop(-2500)).toBe('-$ 2.500');
  });
});

describe('paymentTarget', () => {
  const active = { id: 's1', status: 'ACTIVE' };

  it('navega a pagar solo con servicio ACTIVE y pago PENDING', () => {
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
