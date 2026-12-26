import { describe, expect, it } from 'vitest';
import { isColombianHoliday, refundDueDate } from '../src';

const HOLIDAYS_2027 = [
  '2027-01-01',
  '2027-01-11',
  '2027-03-22',
  '2027-03-25',
  '2027-03-26',
  '2027-05-01',
  '2027-05-10',
  '2027-05-31',
  '2027-06-07',
  '2027-07-05',
  '2027-07-12',
  '2027-07-20',
  '2027-08-07',
  '2027-08-16',
  '2027-10-18',
  '2027-11-01',
  '2027-11-15',
  '2027-12-08',
  '2027-12-25',
];

function daysOf(year: number): string[] {
  const days: string[] = [];
  for (
    let time = Date.UTC(year, 0, 1);
    time < Date.UTC(year + 1, 0, 1);
    time += 86_400_000
  ) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }
  return days;
}

describe('festivos de Colombia (#247)', () => {
  it('2027 tiene exactamente los 19 del calendario', () => {
    expect(daysOf(2027).filter(isColombianHoliday)).toEqual(HOLIDAYS_2027);
  });
});

describe('fecha máxima de una devolución (#247)', () => {
  it.each([
    ['una semana sin festivos', '2027-02-01T15:00:00Z', '2027-02-04'],
    ['un fin de semana', '2027-02-04T15:00:00Z', '2027-02-09'],
    ['un caso abierto en sábado', '2027-02-06T15:00:00Z', '2027-02-10'],
    ['jueves y viernes santos', '2027-03-23T15:00:00Z', '2027-03-30'],
    ['un lunes festivo', '2027-07-08T15:00:00Z', '2027-07-14'],
    ['el cambio de año', '2026-12-30T15:00:00Z', '2027-01-05'],
    ['Navidad en viernes', '2026-12-24T15:00:00Z', '2026-12-30'],
  ])('cuenta tres días hábiles con %s', (_name, openedAt, due) => {
    expect(refundDueDate(new Date(openedAt))).toBe(due);
  });

  it('toma el día de Colombia, no el de UTC', () => {
    expect(refundDueDate(new Date('2027-02-02T04:59:59.999Z'))).toBe(
      '2027-02-04',
    );
    expect(refundDueDate(new Date('2027-02-02T05:00:00.000Z'))).toBe(
      '2027-02-05',
    );
  });
});
