import { describe, expect, it } from 'vitest';
import { formatCop, formatDate } from '../src/lib/format';

describe('formatCop (#130)', () => {
  it('muestra pesos sin decimales, sin espacio y con punto de miles', () => {
    expect(formatCop(95000)).toBe('$95.000');
    expect(formatCop(1234567)).toBe('$1.234.567');
    expect(formatCop(999)).toBe('$999');
    expect(formatCop(0)).toBe('$0');
  });

  it('redondea y conserva el signo', () => {
    expect(formatCop(1500.6)).toBe('$1.501');
    expect(formatCop(-2500)).toBe('-$2.500');
    expect(formatCop(-0.2)).toBe('$0');
  });
});

describe('formatDate (#130)', () => {
  // Fechas construidas en hora local: la app usa la hora del teléfono.
  const now = new Date(2026, 11, 7, 18, 0);
  const iso = (...parts: [number, number, number, number, number]) =>
    new Date(...parts).toISOString();

  it('hoy muestra la hora de 12 horas', () => {
    expect(formatDate(iso(2026, 11, 7, 15, 42), now)).toBe('Hoy · 3:42 p. m.');
    expect(formatDate(iso(2026, 11, 7, 9, 5), now)).toBe('Hoy · 9:05 a. m.');
    expect(formatDate(iso(2026, 11, 7, 0, 0), now)).toBe('Hoy · 12:00 a. m.');
    expect(formatDate(iso(2026, 11, 7, 12, 30), now)).toBe('Hoy · 12:30 p. m.');
  });

  it('otro día muestra día, mes abreviado y año', () => {
    expect(formatDate(iso(2026, 11, 2, 15, 42), now)).toBe('2-dic-2026');
    expect(formatDate(iso(2026, 8, 30, 8, 0), now)).toBe('30-sept-2026');
    expect(formatDate(iso(2025, 11, 7, 15, 42), now)).toBe('7-dic-2025');
  });

  it('una fecha que no se puede leer queda vacía', () => {
    expect(formatDate('no-es-fecha', now)).toBe('');
  });
});
