import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../../app/src/lib/api', () => ({ api }));

import { createQuote } from '../../app/src/lib/apiQuotes';
import {
  amountRangeMessage,
  digitsOnly,
  formatCOP,
  parseAmount,
  quoteErrorMessage,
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

  it('formatCOP da pesos con separador de miles', () => {
    expect(formatCOP(2000000)).toBe('$2.000.000');
  });
});

describe('rango del importe (#60)', () => {
  it('acepta los límites', () => {
    expect(amountRangeMessage(10000)).toBeNull();
    expect(amountRangeMessage(2000000)).toBeNull();
  });

  it('fuera de rango muestra mínimo y máximo', () => {
    for (const n of [9999, 2000001]) {
      expect(amountRangeMessage(n)).toContain('$10.000');
      expect(amountRangeMessage(n)).toContain('$2.000.000');
    }
  });
});

describe('createQuote (#60)', () => {
  beforeEach(() => api.post.mockReset());
  const body = { id: 'q1', amount: 50000, estimatedMinutes: null, note: null };

  it('201 es una cotización nueva', async () => {
    api.post.mockResolvedValue({ status: 201, data: body });
    expect((await createQuote('s1', { amount: 50000 })).replaced).toBe(false);
  });

  it('200 es un reemplazo', async () => {
    api.post.mockResolvedValue({ status: 200, data: body });
    expect((await createQuote('s1', { amount: 50000 })).replaced).toBe(true);
  });
});

describe('mensajes (#60)', () => {
  it('el éxito distingue reemplazo y nueva', () => {
    expect(quoteSuccessMessage(true).text).toContain('actualizó');
    expect(quoteSuccessMessage(false).text).not.toContain('actualizó');
  });

  it('409 OPERATOR_NOT_AVAILABLE pide marcarse disponible', () => {
    const err = {
      response: { status: 409, data: { code: 'OPERATOR_NOT_AVAILABLE' } },
    };
    expect(quoteErrorMessage(err)).toContain('disponible');
  });

  it('otros errores devuelven null', () => {
    expect(quoteErrorMessage(new Error('x'))).toBeNull();
    expect(
      quoteErrorMessage({ response: { status: 409, data: { code: 'OTRO' } } }),
    ).toBeNull();
  });
});
