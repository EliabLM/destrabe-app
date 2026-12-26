import { describe, expect, it } from 'vitest';
import {
  refundCaseReasonSchema,
  refundCaseStatusSchema,
} from '@destrabe/shared';
import { formatDayTime, formatShortDay } from '../src/lib/format';
import {
  REFUND_REASON_DETAIL,
  REFUND_REASON_SHORT,
  caseNumber,
  isOverdue,
  refundAmount,
  refundBadge,
} from '../src/lib/refundCase';
import { REFUND_STATUS } from '../src/lib/status';

const pending = { status: 'PENDING', dueDate: '2026-12-23' } as const;
const at = (iso: string) => Date.parse(iso);

describe('casos de devolución para el administrador (#251)', () => {
  it('el número corto son las últimas 6 letras del número del correo', () => {
    expect(caseNumber('cmjk2x9d40001qz8r7f3k9q')).toBe('#7f3k9q');
  });

  it('el plazo termina con el día en Colombia, no en UTC', () => {
    expect(isOverdue(pending, at('2026-12-24T04:59:59Z'))).toBe(false);
    expect(isOverdue(pending, at('2026-12-24T05:00:00Z'))).toBe(true);
  });

  it('una devolución hecha no pasa el plazo', () => {
    expect(
      isOverdue({ ...pending, status: 'DONE' }, at('2027-01-10T12:00:00Z')),
    ).toBe(false);
  });

  it('el estado que se muestra distingue las vencidas', () => {
    const now = at('2026-12-25T12:00:00Z');
    expect(refundBadge(pending, now)).toBe('OVERDUE');
    expect(refundBadge({ ...pending, dueDate: '2026-12-30' }, now)).toBe(
      'PENDING',
    );
    expect(refundBadge({ ...pending, status: 'DONE' }, now)).toBe('DONE');
    expect(REFUND_STATUS).toEqual({
      PENDING: { label: 'Devolución pendiente', variant: 'warning' },
      OVERDUE: { label: 'Pasó el plazo', variant: 'danger' },
      DONE: { label: 'Devuelta', variant: 'success' },
    });
  });

  it('no deja sin texto ningún motivo ni estado que envíe el backend', () => {
    for (const reason of refundCaseReasonSchema.options) {
      expect(REFUND_REASON_SHORT[reason]).toBeTruthy();
      expect(REFUND_REASON_DETAIL[reason]).toBeTruthy();
    }
    for (const status of refundCaseStatusSchema.options) {
      expect(REFUND_STATUS).toHaveProperty(status);
    }
  });

  it('un cobro en otra moneda no se muestra como pesos', () => {
    expect(refundAmount({ amount: 12000, currency: 'COP' })).toBe('$12.000');
    expect(refundAmount({ amount: 12000, currency: 'USD' })).toBe('12.000 USD');
  });
});

describe('fechas del administrador (#251)', () => {
  const now = new Date(2026, 11, 25, 17, 0);

  it('el día corto dice "hoy" y agrega el año solo si es otro', () => {
    expect(formatShortDay('2026-12-25', now)).toBe('hoy');
    expect(formatShortDay('2026-12-30', now)).toBe('30 dic');
    expect(formatShortDay('2027-01-04', now)).toBe('4 ene 2027');
    expect(
      formatShortDay(new Date(2026, 11, 19, 23, 30).toISOString(), now),
    ).toBe('19 dic');
  });

  it('día y hora completos', () => {
    expect(formatDayTime(new Date(2026, 11, 19, 10, 12).toISOString())).toBe(
      '19 dic 2026 · 10:12 a. m.',
    );
  });
});
