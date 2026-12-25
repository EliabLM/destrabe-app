import { describe, expect, it } from 'vitest';
import { canCompleteService } from '../../app/src/lib/paymentFlow';

describe('canCompleteService', () => {
  it('solo con pago CONFIRMED', () => {
    expect(canCompleteService({ status: 'CONFIRMED' })).toBe(true);
    expect(canCompleteService({ status: 'PENDING' })).toBe(false);
    expect(canCompleteService({ status: 'FAILED' })).toBe(false);
    expect(canCompleteService(null)).toBe(false);
  });
});
