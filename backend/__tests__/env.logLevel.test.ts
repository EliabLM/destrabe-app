import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/lib/env';
import { resolveLogLevel } from '../src/lib/logLevel';

/** #66 — LOG_LEVEL configurable sin publicar una imagen nueva. */
describe('LOG_LEVEL', () => {
  it('acepta debug', () => {
    expect(parseEnv({ NODE_ENV: 'test', LOG_LEVEL: 'debug' }).LOG_LEVEL).toBe(
      'debug',
    );
  });

  it.each(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])(
    'acepta %s',
    (level) => {
      expect(parseEnv({ NODE_ENV: 'test', LOG_LEVEL: level }).LOG_LEVEL).toBe(
        level,
      );
    },
  );

  it('rechaza un valor inválido', () => {
    expect(() => parseEnv({ NODE_ENV: 'test', LOG_LEVEL: 'verbose' })).toThrow(
      /LOG_LEVEL/,
    );
  });

  it('usa info si falta', () => {
    const dev = {
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      BETTER_AUTH_URL: 'http://localhost:3000',
      PAYMENT_WEBHOOK_TOKEN: 'placeholder',
    };
    expect(parseEnv(dev).LOG_LEVEL).toBe('info');
  });

  it('en pruebas queda en silent si falta', () => {
    expect(parseEnv({ NODE_ENV: 'test' }).LOG_LEVEL).toBe('silent');
  });

  it('el logger resuelve el mismo nivel desde el entorno', () => {
    expect(resolveLogLevel({ NODE_ENV: 'production' })).toBe('info');
    expect(resolveLogLevel({ NODE_ENV: 'test' })).toBe('silent');
    expect(resolveLogLevel({ LOG_LEVEL: 'warn' })).toBe('warn');
    expect(() => resolveLogLevel({ LOG_LEVEL: 'x' })).toThrow(/LOG_LEVEL/);
  });
});
