import { describe, it, expect } from 'vitest';
import { parseEnv } from '../src/lib/env';

describe('parseEnv', () => {
  it('parses valid env into a typed object', () => {
    const env = parseEnv({ PORT: '3000', NODE_ENV: 'test' });
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('test');
  });

  it('defaults NODE_ENV to development when absent', () => {
    const env = parseEnv({
      PORT: '3000',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      BETTER_AUTH_URL: 'http://localhost:3000',
      PAYMENT_WEBHOOK_TOKEN: 'test-webhook-token',
    });
    expect(env.NODE_ENV).toBe('development');
  });

  it('throws mentioning PORT when PORT is not numeric', () => {
    expect(() => parseEnv({ PORT: 'abc' })).toThrow(/PORT/);
  });
});

describe('parseEnv — auth vars (REQ-004)', () => {
  const VALID_SECRET = 'a'.repeat(32);
  const VALID_URL = 'http://localhost:3000';

  it('sets BETTER_AUTH_SECRET and BETTER_AUTH_URL when provided (valid)', () => {
    const env = parseEnv({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
      PAYMENT_WEBHOOK_TOKEN: 'test-webhook-token',
    });
    expect(env.BETTER_AUTH_SECRET).toBe(VALID_SECRET);
    expect(env.BETTER_AUTH_URL).toBe(VALID_URL);
  });

  it('keeps PLIVO_* as string | undefined when not provided', () => {
    const env = parseEnv({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
      PAYMENT_WEBHOOK_TOKEN: 'test-webhook-token',
    });
    expect(env.PLIVO_AUTH_ID).toBeUndefined();
    expect(env.PLIVO_AUTH_TOKEN).toBeUndefined();
    expect(env.PLIVO_PHONE_NUMBER).toBeUndefined();
  });

  it('keeps PLIVO_* values when provided', () => {
    const env = parseEnv({
      NODE_ENV: 'development',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
      PAYMENT_WEBHOOK_TOKEN: 'test-webhook-token',
      PLIVO_AUTH_ID: 'auth-id',
      PLIVO_AUTH_TOKEN: 'auth-token',
      PLIVO_PHONE_NUMBER: '+571234567890',
    });
    expect(env.PLIVO_AUTH_ID).toBe('auth-id');
    expect(env.PLIVO_AUTH_TOKEN).toBe('auth-token');
    expect(env.PLIVO_PHONE_NUMBER).toBe('+571234567890');
  });

  it('throws mentioning BETTER_AUTH_SECRET when it is absent (non-test env)', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        BETTER_AUTH_URL: VALID_URL,
      }),
    ).toThrow(/BETTER_AUTH_SECRET/);
  });

  it('throws mentioning BETTER_AUTH_SECRET when it is shorter than 32 chars', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        BETTER_AUTH_SECRET: 'too-short',
        BETTER_AUTH_URL: VALID_URL,
      }),
    ).toThrow(/BETTER_AUTH_SECRET/);
  });

  it('throws mentioning BETTER_AUTH_URL when it is absent (non-test env)', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        BETTER_AUTH_SECRET: VALID_SECRET,
      }),
    ).toThrow(/BETTER_AUTH_URL/);
  });

  it('throws mentioning BETTER_AUTH_URL when it is not a valid URL', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        BETTER_AUTH_SECRET: VALID_SECRET,
        BETTER_AUTH_URL: 'not-a-url',
      }),
    ).toThrow(/BETTER_AUTH_URL/);
  });
});

describe('parseEnv — service env vars T10 (REQ-008)', () => {
  const VALID_SECRET = 'a'.repeat(32);
  const VALID_URL = 'http://localhost:3000';

  it('does not require REDIS_URL in production (DCC-19)', () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      CORS_ORIGIN: 'https://app.example.invalid',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
      PAYMENT_WEBHOOK_TOKEN: 'test-webhook-token',
    });
    expect(env).not.toHaveProperty('REDIS_URL');
  });

  it('defaults SERVICE_EXPIRY_SWEEP_SECONDS to 60 and accepts overrides', () => {
    const base = {
      NODE_ENV: 'test',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    };
    expect(parseEnv(base).SERVICE_EXPIRY_SWEEP_SECONDS).toBe(60);
    expect(
      parseEnv({ ...base, SERVICE_EXPIRY_SWEEP_SECONDS: '15' })
        .SERVICE_EXPIRY_SWEEP_SECONDS,
    ).toBe(15);
    expect(() =>
      parseEnv({ ...base, SERVICE_EXPIRY_SWEEP_SECONDS: '0' }),
    ).toThrow();
  });

  it('defaults SERVICE_TIMEOUT_MINUTES to 15 when absent', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    });
    expect(env.SERVICE_TIMEOUT_MINUTES).toBe(15);
  });

  it('accepts SERVICE_TIMEOUT_MINUTES override', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      SERVICE_TIMEOUT_MINUTES: '30',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    });
    expect(env.SERVICE_TIMEOUT_MINUTES).toBe(30);
  });

  it('defaults NEARBY_RADIUS_KM to 5 when absent', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    });
    expect(env.NEARBY_RADIUS_KM).toBe(5);
  });

  it('accepts NEARBY_RADIUS_KM override', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      NEARBY_RADIUS_KM: '10',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    });
    expect(env.NEARBY_RADIUS_KM).toBe(10);
  });
});

describe('parseEnv — payment env vars T2 (cambio-006)', () => {
  const VALID_SECRET = 'a'.repeat(32);
  const VALID_URL = 'http://localhost:3000';

  it('defaults PAYMENT_GATEWAY to stub when absent', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    });
    expect(env.PAYMENT_GATEWAY).toBe('stub');
  });

  it('rejects PAYMENT_GATEWAY=mercadopago, retired in #235', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        PAYMENT_GATEWAY: 'mercadopago',
        BETTER_AUTH_SECRET: VALID_SECRET,
        BETTER_AUTH_URL: VALID_URL,
      }),
    ).toThrow(/PAYMENT_GATEWAY/);
  });

  it('defaults PAYMENT_COMMISSION_RATE to 10 when absent (DCC-08)', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    });
    expect(env.PAYMENT_COMMISSION_RATE).toBe(10);
  });

  it('accepts PAYMENT_COMMISSION_RATE override', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      PAYMENT_COMMISSION_RATE: '15',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    });
    expect(env.PAYMENT_COMMISSION_RATE).toBe(15);
  });

  it('rejects decimal PAYMENT_COMMISSION_RATE', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        PAYMENT_COMMISSION_RATE: '7.5',
        BETTER_AUTH_SECRET: VALID_SECRET,
        BETTER_AUTH_URL: VALID_URL,
      }),
    ).toThrow();
  });

  it('rejects PAYMENT_COMMISSION_RATE above 100', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        PAYMENT_COMMISSION_RATE: '150',
        BETTER_AUTH_SECRET: VALID_SECRET,
        BETTER_AUTH_URL: VALID_URL,
      }),
    ).toThrow();
  });

  it('rejects PAYMENT_COMMISSION_RATE negative', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        PAYMENT_COMMISSION_RATE: '-5',
        BETTER_AUTH_SECRET: VALID_SECRET,
        BETTER_AUTH_URL: VALID_URL,
      }),
    ).toThrow();
  });

  it('provides default PAYMENT_WEBHOOK_TOKEN in test mode', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    });
    expect(env.PAYMENT_WEBHOOK_TOKEN).toBe('test-webhook-token');
  });

  it('throws mentioning PAYMENT_WEBHOOK_TOKEN when absent in development mode', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        BETTER_AUTH_SECRET: VALID_SECRET,
        BETTER_AUTH_URL: VALID_URL,
      }),
    ).toThrow(/PAYMENT_WEBHOOK_TOKEN/);
  });

  it('throws mentioning PAYMENT_WEBHOOK_TOKEN when absent in production mode', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
        CORS_ORIGIN: 'https://app.example.invalid',
        BETTER_AUTH_SECRET: VALID_SECRET,
        BETTER_AUTH_URL: VALID_URL,
      }),
    ).toThrow(/PAYMENT_WEBHOOK_TOKEN/);
  });

  it('accepts PAYMENT_WEBHOOK_TOKEN in development mode when provided', () => {
    const env = parseEnv({
      NODE_ENV: 'development',
      PAYMENT_WEBHOOK_TOKEN: 'super-secret-token',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    });
    expect(env.PAYMENT_WEBHOOK_TOKEN).toBe('super-secret-token');
  });
});

describe('parseEnv — sin variables de Mercado Pago (#235)', () => {
  it('no expone las variables retiradas', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      BETTER_AUTH_SECRET: 'a'.repeat(32),
      BETTER_AUTH_URL: 'http://localhost:3000',
      MP_ACCESS_TOKEN: 'token',
      MP_SANDBOX: 'false',
    });
    expect(Object.keys(env).filter((k) => k.startsWith('MP_'))).toEqual([]);
  });

  it('en producción con el stub no pide credenciales de pasarela', () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      CORS_ORIGIN: 'https://app.example.invalid',
      BETTER_AUTH_SECRET: 'a'.repeat(32),
      BETTER_AUTH_URL: 'http://localhost:3000',
      PAYMENT_WEBHOOK_TOKEN: 'some-token',
    });
    expect(env.PAYMENT_GATEWAY).toBe('stub');
  });
});

describe('parseEnv — CORS_ORIGIN (cambio-008 T1)', () => {
  const VALID_SECRET = 'a'.repeat(32);
  const VALID_URL = 'http://localhost:3000';

  it('defaults CORS_ORIGIN to "*" when absent', () => {
    const env = parseEnv({
      NODE_ENV: 'test',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
    });
    expect(env.CORS_ORIGIN).toBe('*');
  });

  it('accepts a custom CORS_ORIGIN value', () => {
    const env = parseEnv({
      NODE_ENV: 'development',
      CORS_ORIGIN: 'https://app.destrabe.com',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
      PAYMENT_WEBHOOK_TOKEN: 'test-webhook-token',
    });
    expect(env.CORS_ORIGIN).toBe('https://app.destrabe.com');
  });

  it('accepts explicit "*" as CORS_ORIGIN', () => {
    const env = parseEnv({
      NODE_ENV: 'development',
      CORS_ORIGIN: '*',
      BETTER_AUTH_SECRET: VALID_SECRET,
      BETTER_AUTH_URL: VALID_URL,
      PAYMENT_WEBHOOK_TOKEN: 'test-webhook-token',
    });
    expect(env.CORS_ORIGIN).toBe('*');
  });
});

describe('parseEnv — Wompi (#236)', () => {
  const SANDBOX = {
    WOMPI_PUBLIC_KEY: 'pub_test_marcador',
    WOMPI_INTEGRITY_SECRET: 'test_integrity_marcador',
    WOMPI_EVENTS_SECRET: 'test_events_marcador',
    WOMPI_PRIVATE_KEY: 'prv_test_marcador',
  };
  const base = {
    NODE_ENV: 'development',
    BETTER_AUTH_SECRET: 'a'.repeat(32),
    BETTER_AUTH_URL: 'http://localhost:3000',
    PAYMENT_GATEWAY: 'wompi',
  };

  it('arranca con las cuatro llaves de sandbox y sin el token del stub', () => {
    const env = parseEnv({ ...base, ...SANDBOX });

    expect(env.PAYMENT_GATEWAY).toBe('wompi');
    expect(env.WOMPI_PUBLIC_KEY).toBe(SANDBOX.WOMPI_PUBLIC_KEY);
  });

  it('arranca con las cuatro llaves de producción', () => {
    expect(() =>
      parseEnv({
        ...base,
        WOMPI_PUBLIC_KEY: 'pub_prod_marcador',
        WOMPI_INTEGRITY_SECRET: 'prod_integrity_marcador',
        WOMPI_EVENTS_SECRET: 'prod_events_marcador',
        WOMPI_PRIVATE_KEY: 'prv_prod_marcador',
      }),
    ).not.toThrow();
  });

  it.each(Object.keys(SANDBOX))(
    'sin %s no arranca y no muestra las otras llaves',
    (name) => {
      const input: Record<string, string> = { ...base, ...SANDBOX };
      delete input[name];

      expect(() => parseEnv(input)).toThrow(name);
      try {
        parseEnv(input);
      } catch (err) {
        expect(String(err)).not.toMatch(/marcador/);
      }
    },
  );

  it('usa las llaves recortadas y dice el ambiente', () => {
    const env = parseEnv({
      ...base,
      WOMPI_PUBLIC_KEY: ' pub_test_marcador\n',
      WOMPI_INTEGRITY_SECRET: 'test_integrity_marcador ',
      WOMPI_EVENTS_SECRET: '\ttest_events_marcador\n',
      WOMPI_PRIVATE_KEY: ' prv_test_marcador ',
    });

    expect(env.WOMPI_PUBLIC_KEY).toBe('pub_test_marcador');
    expect(env.WOMPI_INTEGRITY_SECRET).toBe('test_integrity_marcador');
    expect(env.WOMPI_EVENTS_SECRET).toBe('test_events_marcador');
    expect(env.WOMPI_PRIVATE_KEY).toBe('prv_test_marcador');
    expect(env.WOMPI_ENVIRONMENT).toBe('sandbox');
  });

  it('con llaves de producción el ambiente es production', () => {
    const env = parseEnv({
      ...base,
      WOMPI_PUBLIC_KEY: 'pub_prod_marcador',
      WOMPI_INTEGRITY_SECRET: 'prod_integrity_marcador',
      WOMPI_EVENTS_SECRET: 'prod_events_marcador',
      WOMPI_PRIVATE_KEY: 'prv_prod_marcador',
    });

    expect(env.WOMPI_ENVIRONMENT).toBe('production');
  });

  it('mezclar llaves de sandbox y producción impide arrancar', () => {
    const input = { ...base, ...SANDBOX, WOMPI_EVENTS_SECRET: 'prod_events_x' };

    expect(() => parseEnv(input)).toThrow(/WOMPI_EVENTS_SECRET/);
  });

  it('una llave privada de producción con las de sandbox impide arrancar (#237)', () => {
    const input = { ...base, ...SANDBOX, WOMPI_PRIVATE_KEY: 'prv_prod_x' };

    expect(() => parseEnv(input)).toThrow(/WOMPI_PRIVATE_KEY/);
    try {
      parseEnv(input);
    } catch (err) {
      expect(String(err)).not.toMatch(/prv_prod_x/);
    }
  });

  it('una llave sin prefijo de Wompi impide arrancar', () => {
    const input = { ...base, ...SANDBOX, WOMPI_PUBLIC_KEY: 'otra-llave' };

    expect(() => parseEnv(input)).toThrow(/WOMPI_PUBLIC_KEY/);
  });

  it('con el stub, el token sigue siendo obligatorio', () => {
    expect(() => parseEnv({ ...base, PAYMENT_GATEWAY: 'stub' })).toThrow(
      /PAYMENT_WEBHOOK_TOKEN/,
    );
  });
});

describe('parseEnv — correo de devoluciones (#248)', () => {
  const base = {
    NODE_ENV: 'test',
    BETTER_AUTH_SECRET: 'a'.repeat(32),
    BETTER_AUTH_URL: 'http://localhost:3000',
  };
  const EMAIL = {
    RESEND_API_KEY: 're_marcador',
    REFUND_NOTICE_FROM: 'avisos@example.com',
    REFUND_NOTICE_TO: 'admin@example.com',
  };

  it('lee la llave, el remitente y el destinatario, recortados', () => {
    expect(
      parseEnv({ ...base, ...EMAIL, RESEND_API_KEY: ' re_marcador\n' }),
    ).toMatchObject(EMAIL);
  });

  it('sin ninguna variable arranca', () => {
    expect(parseEnv(base).RESEND_API_KEY).toBeUndefined();
  });

  it('una variable vacía cuenta como ausente', () => {
    const env = parseEnv({
      ...base,
      RESEND_API_KEY: '',
      REFUND_NOTICE_FROM: ' ',
      REFUND_NOTICE_TO: '',
    });

    expect(env.RESEND_API_KEY).toBeUndefined();
    expect(env.REFUND_NOTICE_FROM).toBeUndefined();
    expect(env.REFUND_NOTICE_TO).toBeUndefined();
  });

  it.each(['REFUND_NOTICE_FROM', 'REFUND_NOTICE_TO'])(
    'con llave y sin %s no arranca y no muestra valores',
    (name) => {
      const input = { ...base, ...EMAIL, [name]: '' };

      expect(() => parseEnv(input)).toThrow(name);
      expect(() => parseEnv(input)).not.toThrow(/re_marcador|example\.com/);
    },
  );

  it('un destinatario que no es un correo impide arrancar', () => {
    const input = { ...base, ...EMAIL, REFUND_NOTICE_TO: 'no-es-correo' };

    expect(() => parseEnv(input)).toThrow(/REFUND_NOTICE_TO/);
    expect(() => parseEnv(input)).not.toThrow(/no-es-correo/);
  });
});
