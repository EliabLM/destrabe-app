import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../../app/src/lib/api', () => ({ api }));

import { acceptQuote, quoteChangedAmount } from '../../app/src/lib/apiQuotes';

beforeEach(() => {
  api.post.mockReset();
});

describe('acceptQuote (#62)', () => {
  it('envía el importe que el cliente vio', async () => {
    api.post.mockResolvedValue({ data: { id: 's1', status: 'ACTIVE' } });
    await acceptQuote('q1', 50000);
    expect(api.post).toHaveBeenCalledWith('/quotes/q1/accept', {
      expectedAmount: 50000,
    });
  });
});

describe('quoteChangedAmount (#62)', () => {
  const conflict = (data: unknown, status = 409) => ({
    response: { status, data },
  });

  it('devuelve el importe nuevo ante 409 QUOTE_CHANGED', () => {
    expect(
      quoteChangedAmount(
        conflict({ code: 'QUOTE_CHANGED', amount: 80000, error: 'x' }),
      ),
    ).toBe(80000);
  });

  it('devuelve null ante otros errores', () => {
    expect(
      quoteChangedAmount(conflict({ code: 'ALREADY_ACCEPTED' })),
    ).toBeNull();
    expect(
      quoteChangedAmount(conflict({ code: 'QUOTE_CHANGED', amount: 1 }, 400)),
    ).toBeNull();
    expect(quoteChangedAmount(new Error('red'))).toBeNull();
    expect(quoteChangedAmount(undefined)).toBeNull();
  });
});
