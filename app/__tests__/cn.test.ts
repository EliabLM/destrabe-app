import { describe, expect, it } from 'vitest';
import { cn } from '../src/lib/utils';

describe('cn con los tokens del Design (#130)', () => {
  it('el tamaño de texto y el color no se pisan', () => {
    expect(cn('text-body', 'text-foreground')).toBe(
      'text-body text-foreground',
    );
  });

  it('gana el último tamaño y la última familia', () => {
    expect(cn('text-body', 'text-h2')).toBe('text-h2');
    expect(cn('font-sans', 'font-heading')).toBe('font-heading');
    expect(cn('font-heading', 'font-semibold')).toBe('font-semibold');
  });
});
