import { describe, expect, it } from 'vitest';
import {
  NO_SHOW_DEFAULT_ARRIVAL_MINUTES,
  NO_SHOW_MARGIN_MINUTES,
} from '@destrabe/shared';
import { noShowReportableFrom } from '../src/services/noShowReport';

const confirmedAt = new Date('2026-12-28T10:00:00.000Z');

describe('noShowReportableFrom (#245)', () => {
  it.each([
    ['los minutos de la cotización más 15', 40, '2026-12-28T10:55:00.000Z'],
    ['30 minutos si no hay estimado', null, '2026-12-28T10:45:00.000Z'],
    ['el máximo de 120', 120, '2026-12-28T12:15:00.000Z'],
    ['120 si el guardado es mayor', 100_000, '2026-12-28T12:15:00.000Z'],
    ['un estimado menor que el mínimo', 1, '2026-12-28T10:16:00.000Z'],
  ])('usa %s', (_name, estimatedMinutes, expected) => {
    expect(noShowReportableFrom({ confirmedAt, estimatedMinutes })).toEqual(
      new Date(expected),
    );
  });

  it('el margen es de 15 minutos y el estimado por defecto, de 30', () => {
    expect(NO_SHOW_MARGIN_MINUTES).toBe(15);
    expect(NO_SHOW_DEFAULT_ARRIVAL_MINUTES).toBe(30);
  });
});
