import { describe, expect, it } from 'vitest';
import {
  CLIENT_REFUND_WINDOW_MINUTES,
  cancelServiceSchema,
} from '../src/index';

describe('cancelServiceSchema (#243)', () => {
  it.each(['FULL', 'NONE'])('acepta expectedRefund %s', (expectedRefund) => {
    expect(cancelServiceSchema.parse({ expectedRefund })).toEqual({
      expectedRefund,
    });
  });

  it.each([{}, { expectedRefund: 'PARTIAL' }, { expectedRefund: true }])(
    'rechaza %j',
    (body) => {
      expect(cancelServiceSchema.safeParse(body).success).toBe(false);
    },
  );

  it('rechaza campos de más', () => {
    expect(
      cancelServiceSchema.safeParse({ expectedRefund: 'FULL', amount: 1 })
        .success,
    ).toBe(false);
  });

  it('la ventana del cliente es de 5 minutos', () => {
    expect(CLIENT_REFUND_WINDOW_MINUTES).toBe(5);
  });
});
