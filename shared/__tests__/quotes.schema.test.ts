import { describe, it, expect } from 'vitest';
import { ZodError } from 'zod';
import {
  createQuoteSchema,
  acceptQuoteSchema,
} from '../src/schemas/service.schema';
import {
  QUOTE_AMOUNT_MAX_COP,
  QUOTE_AMOUNT_MIN_COP,
  QUOTE_ARRIVAL_MAX_MINUTES,
  QUOTE_ARRIVAL_MIN_MINUTES,
} from '../src/schemas/inputBounds.schema';

describe('createQuoteSchema (REQ-004)', () => {
  it('parses a valid body with all fields', () => {
    const parsed = createQuoteSchema.parse({
      amount: 150000,
      estimatedMinutes: 30,
      note: 'Llego en 30 min',
    });
    expect(parsed.amount).toBe(150000);
    expect(parsed.estimatedMinutes).toBe(30);
    expect(parsed.note).toBe('Llego en 30 min');
  });

  it('parses with only amount and estimatedMinutes', () => {
    const parsed = createQuoteSchema.parse({
      amount: 60000,
      estimatedMinutes: 20,
    });
    expect(parsed.amount).toBe(60000);
    expect(parsed.estimatedMinutes).toBe(20);
    expect(parsed.note).toBeUndefined();
  });

  it('rejects missing amount', () => {
    expect(() => createQuoteSchema.parse({ estimatedMinutes: 20 })).toThrow(
      ZodError,
    );
  });

  it('rejects zero amount', () => {
    expect(() =>
      createQuoteSchema.parse({ amount: 0, estimatedMinutes: 20 }),
    ).toThrow(ZodError);
  });

  it('rejects negative amount', () => {
    expect(() =>
      createQuoteSchema.parse({ amount: -100, estimatedMinutes: 20 }),
    ).toThrow(ZodError);
  });

  it('rejects decimal amount (COP enteros)', () => {
    expect(() =>
      createQuoteSchema.parse({ amount: 50000.5, estimatedMinutes: 20 }),
    ).toThrow(ZodError);
  });

  it('accepts the configured bounds and rejects values outside them', () => {
    expect(QUOTE_AMOUNT_MIN_COP).toBe(50_000);
    expect(QUOTE_AMOUNT_MAX_COP).toBe(2_000_000);
    expect(
      createQuoteSchema.parse({
        amount: QUOTE_AMOUNT_MIN_COP,
        estimatedMinutes: 20,
      }).amount,
    ).toBe(QUOTE_AMOUNT_MIN_COP);
    expect(
      createQuoteSchema.parse({
        amount: QUOTE_AMOUNT_MAX_COP,
        estimatedMinutes: 20,
      }).amount,
    ).toBe(QUOTE_AMOUNT_MAX_COP);
    expect(() =>
      createQuoteSchema.parse({
        amount: QUOTE_AMOUNT_MIN_COP - 1,
        estimatedMinutes: 20,
      }),
    ).toThrow(ZodError);
    expect(() =>
      createQuoteSchema.parse({
        amount: QUOTE_AMOUNT_MAX_COP + 1,
        estimatedMinutes: 20,
      }),
    ).toThrow(ZodError);
  });

  it('rejects amount sent as string', () => {
    expect(() =>
      createQuoteSchema.parse({ amount: '50000', estimatedMinutes: 20 }),
    ).toThrow(ZodError);
  });

  it('rejects non-integer estimatedMinutes', () => {
    expect(() =>
      createQuoteSchema.parse({ amount: 50000, estimatedMinutes: 1.5 }),
    ).toThrow(ZodError);
  });

  it('exige el tiempo de llegada entre 5 y 120 minutos (#244)', () => {
    expect(QUOTE_ARRIVAL_MIN_MINUTES).toBe(5);
    expect(QUOTE_ARRIVAL_MAX_MINUTES).toBe(120);
    for (const estimatedMinutes of [5, 120]) {
      expect(
        createQuoteSchema.parse({ amount: 50000, estimatedMinutes })
          .estimatedMinutes,
      ).toBe(estimatedMinutes);
    }
    for (const estimatedMinutes of [undefined, null, '20', 0, 4, 121]) {
      expect(
        createQuoteSchema.safeParse({ amount: 50000, estimatedMinutes })
          .success,
      ).toBe(false);
    }
  });

  it('rejects note longer than 500 chars', () => {
    expect(() =>
      createQuoteSchema.parse({
        amount: 50000,
        estimatedMinutes: 20,
        note: 'x'.repeat(501),
      }),
    ).toThrow(ZodError);
  });
});

describe('acceptQuoteSchema (REQ-004)', () => {
  it('acepta el importe de una cotización anterior al mínimo (#240)', () => {
    expect(acceptQuoteSchema.parse({ expectedAmount: 30000 })).toEqual({
      expectedAmount: 30000,
    });
    expect(acceptQuoteSchema.parse({ expectedAmount: 1 })).toEqual({
      expectedAmount: 1,
    });
  });

  it('exige expectedAmount entero dentro de los límites (#62)', () => {
    expect(acceptQuoteSchema.parse({ expectedAmount: 50000 })).toEqual({
      expectedAmount: 50000,
    });
    for (const body of [
      {},
      { expectedAmount: 50000.5 },
      { expectedAmount: '50000' },
      { expectedAmount: 0 },
      { expectedAmount: -1 },
      { expectedAmount: QUOTE_AMOUNT_MAX_COP + 1 },
      { expectedAmount: 50000, otro: 1 },
    ]) {
      expect(() => acceptQuoteSchema.parse(body)).toThrow(ZodError);
    }
  });
});
