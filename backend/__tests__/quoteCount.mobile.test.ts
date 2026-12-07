import { describe, expect, it } from 'vitest';

import { quoteCountLabel } from '../../app/src/lib/quoteCount';

describe('quoteCountLabel (REQ-OF-001)', () => {
  it.each([
    [0, 'Sin cotizaciones'],
    [1, '1 cotización'],
    [3, '3 cotizaciones'],
  ])('quoteCount %i → %s', (count, label) => {
    expect(quoteCountLabel(count)).toBe(label);
  });
});

describe('quoteCountLabel sin quoteCount (REQ-OF-002)', () => {
  it.each([[undefined], [null], ['3'], [-1], [1.5], [NaN]])(
    '%s → null',
    (count) => {
      expect(quoteCountLabel(count)).toBeNull();
    },
  );
});
