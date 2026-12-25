import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../../app/src/lib/api', () => ({ api }));

import { createQuote } from '../../app/src/lib/apiQuotes';
import {
  amountRangeMessage,
  digitsOnly,
  minutesRangeMessage,
  parseAmount,
  isOperatorNotAvailable,
  quoteSuccessMessage,
} from '../../app/src/lib/quoteAmount';

describe('importe como entero (#60)', () => {
  it('digitsOnly quita separadores y letras', () => {
    expect(digitsOnly('50.000')).toBe('50000');
    expect(digitsOnly('1,250 000 COP')).toBe('1250000');
    expect(digitsOnly('')).toBe('');
  });

  it('parseAmount devuelve un entero o null', () => {
    expect(parseAmount('50.000')).toBe(50000);
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });
});

describe('rango del importe (#60)', () => {
  it('acepta los límites', () => {
    expect(amountRangeMessage(50000)).toBeNull();
    expect(amountRangeMessage(2000000)).toBeNull();
  });

  it('fuera de rango dice el límite que se pasó (#239)', () => {
    expect(amountRangeMessage(49999)).toBe(
      'La cotización mínima es de $50.000.',
    );
    expect(amountRangeMessage(2000001)).toBe(
      'La cotización máxima es de $2.000.000.',
    );
  });
});

describe('rango del tiempo de llegada (#244)', () => {
  it('acepta los límites', () => {
    expect(minutesRangeMessage(5)).toBeNull();
    expect(minutesRangeMessage(120)).toBeNull();
  });

  it('fuera de rango dice el límite que se pasó', () => {
    expect(minutesRangeMessage(4)).toBe('El tiempo mínimo es de 5 minutos.');
    expect(minutesRangeMessage(121)).toBe(
      'El tiempo máximo es de 120 minutos.',
    );
  });
});

describe('createQuote (#60)', () => {
  beforeEach(() => api.post.mockReset());
  const body = { id: 'q1', amount: 50000, estimatedMinutes: 25, note: null };
  const input = { amount: 50000, estimatedMinutes: 25 };

  it('201 es una cotización nueva', async () => {
    api.post.mockResolvedValue({ status: 201, data: body });
    expect((await createQuote('s1', input)).replaced).toBe(false);
  });

  it('200 es un reemplazo', async () => {
    api.post.mockResolvedValue({ status: 200, data: body });
    expect((await createQuote('s1', input)).replaced).toBe(true);
  });
});

describe('mensajes (#60)', () => {
  it('el éxito distingue reemplazo y nueva', () => {
    expect(quoteSuccessMessage(true).title).toBe('Cotización actualizada.');
    expect(quoteSuccessMessage(false)).toEqual({
      title: 'Cotización enviada.',
      text: 'El cliente ya puede verla.',
    });
  });

  it('reconoce el 409 OPERATOR_NOT_AVAILABLE y ningún otro error', () => {
    const conflict = (code: string) => ({
      response: { status: 409, data: { code } },
    });
    expect(isOperatorNotAvailable(conflict('OPERATOR_NOT_AVAILABLE'))).toBe(
      true,
    );
    expect(isOperatorNotAvailable(conflict('OTRO'))).toBe(false);
    expect(isOperatorNotAvailable(new Error('x'))).toBe(false);
  });
});
