import { describe, expect, it } from 'vitest';
import { refundDecision } from '../src/services/paidCancellation';

const confirmedAt = new Date('2026-12-28T10:00:00.000Z');
const at = (iso: string) => new Date(iso);

describe('refundDecision (#243)', () => {
  it('el operador siempre devuelve completa, sin hora límite', () => {
    expect(
      refundDecision({
        role: 'OPERATOR',
        confirmedAt,
        now: at('2026-12-28T15:00:00.000Z'),
        amount: 20000,
      }),
    ).toEqual({ refund: 'FULL', refundAmount: 20000, refundableUntil: null });
  });

  it.each([
    '2026-12-28T10:00:00.000Z',
    '2026-12-28T10:04:59.999Z',
    '2026-12-28T10:05:00.000Z',
  ])('el cliente a las %s recibe devolución completa', (now) => {
    expect(
      refundDecision({
        role: 'CLIENT',
        confirmedAt,
        now: at(now),
        amount: 20000,
      }),
    ).toEqual({
      refund: 'FULL',
      refundAmount: 20000,
      refundableUntil: at('2026-12-28T10:05:00.000Z'),
    });
  });

  it('el cliente un milisegundo después no recibe devolución', () => {
    expect(
      refundDecision({
        role: 'CLIENT',
        confirmedAt,
        now: at('2026-12-28T10:05:00.001Z'),
        amount: 20000,
      }),
    ).toEqual({
      refund: 'NONE',
      refundAmount: 0,
      refundableUntil: at('2026-12-28T10:05:00.000Z'),
    });
  });
});
