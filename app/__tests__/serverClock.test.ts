import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serverNow, syncServerClock } from '../src/lib/serverClock';

const NOW = Date.parse('2026-12-25T20:46:00.000Z');
const at = (ms: number) => new Date(NOW + ms).toUTCString();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  syncServerClock(at(0));
});
afterEach(() => vi.useRealTimers());

describe('hora del servidor', () => {
  it('corrige un teléfono adelantado o atrasado', () => {
    syncServerClock(at(-420_000));
    expect(serverNow()).toBe(NOW - 420_000);

    syncServerClock(at(60_000));
    expect(serverNow()).toBe(NOW + 60_000);
  });

  it('ignora diferencias de menos de 2 segundos', () => {
    syncServerClock(at(60_000));
    syncServerClock(at(61_000));

    expect(serverNow()).toBe(NOW + 60_000);
  });

  it.each([undefined, '', 'ayer', 5])(
    'con la cabecera %j conserva lo que sabía',
    (header) => {
      syncServerClock(at(60_000));
      syncServerClock(header);

      expect(serverNow()).toBe(NOW + 60_000);
    },
  );
});
