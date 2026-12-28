import { z } from 'zod';
import {
  parseFeatureFlagsConfig,
  type FeatureFlagsConfig,
} from './featureFlagsConfig';
import { resolveLogLevel, type LogLevel } from './logLevel';

const TEST_DEFAULTS = {
  BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-32chars',
  BETTER_AUTH_URL: 'http://localhost:3000',
  PAYMENT_WEBHOOK_TOKEN: 'test-webhook-token',
} as const;

const blankAsAbsent = (value: unknown) =>
  typeof value === 'string' && !value.trim() ? undefined : value;

const optionalEmail = z.preprocess(
  blankAsAbsent,
  z.string().trim().pipe(z.email()).optional(),
);

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().optional(),
  SERVICE_TIMEOUT_MINUTES: z.coerce.number().int().positive().default(15),
  SERVICE_EXPIRY_SWEEP_SECONDS: z.coerce.number().int().positive().default(60),
  NEARBY_RADIUS_KM: z.coerce.number().positive().default(5),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  BETTER_AUTH_URL: z.string().url('BETTER_AUTH_URL must be a valid URL'),
  PLIVO_AUTH_ID: z.string().optional(),
  PLIVO_AUTH_TOKEN: z.string().optional(),
  PLIVO_PHONE_NUMBER: z.string().optional(),
  PAYMENT_GATEWAY: z.enum(['stub', 'wompi']).default('stub'),
  PAYMENT_COMMISSION_RATE: z.coerce.number().int().min(0).max(100).default(10),
  PAYMENT_WEBHOOK_TOKEN: z.string().optional(),
  WOMPI_PUBLIC_KEY: z.string().trim().optional(),
  WOMPI_INTEGRITY_SECRET: z.string().trim().optional(),
  WOMPI_EVENTS_SECRET: z.string().trim().optional(),
  WOMPI_PRIVATE_KEY: z.string().trim().optional(),
  RESEND_API_KEY: z.preprocess(blankAsAbsent, z.string().trim().optional()),
  REFUND_NOTICE_FROM: optionalEmail,
  REFUND_NOTICE_TO: optionalEmail,
  CORS_ORIGIN: z.string().default('*'),
  TRUST_PROXY: z.string().trim().min(1).default('loopback,uniquelocal'),
  SMS_LIMIT_PHONE_15MIN: z.coerce.number().int().positive().default(3),
  SMS_LIMIT_PHONE_DAY: z.coerce.number().int().positive().default(10),
  SMS_LIMIT_IP_HOUR: z.coerce.number().int().positive().default(10),
  SMS_LIMIT_IP_DAY: z.coerce.number().int().positive().default(30),
  SMS_DAILY_CAP: z.coerce.number().int().positive().default(20),
  OTP_TEST_NUMBERS: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? '')
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean),
    )
    .pipe(
      z.array(
        z
          .string()
          .regex(/^\+573\d{9}$/, 'OTP_TEST_NUMBERS: solo móviles +573…'),
      ),
    ),
  OTP_TEST_CODE: z
    .string()
    .regex(/^\d{6}$/, 'OTP_TEST_CODE debe tener 6 dígitos')
    .optional(),
  OTP_LOG_NUMBERS: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? '')
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean),
    )
    .pipe(
      z.array(
        z.string().regex(/^\+573\d{9}$/, 'OTP_LOG_NUMBERS: solo móviles +573…'),
      ),
    ),
  FEATURE_FLAGS: z.string().optional(),
  PHOTO_UPLOADS_PER_HOUR: z.coerce.number().int().positive().default(20),
  MAPBOX_ACCESS_TOKEN: z.preprocess(
    blankAsAbsent,
    z
      .string()
      .trim()
      .regex(
        /^(pk|sk)\.\S+$/,
        'MAPBOX_ACCESS_TOKEN must be a Mapbox token (pk. or sk.)',
      )
      .optional(),
  ),
});

export const S3_VARIABLES = [
  'S3_ENDPOINT',
  'S3_REGION',
  'S3_BUCKET',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
] as const;

export interface PhotoBucketConfig {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

function photoBucketFromEnv(
  input: Record<string, string | undefined>,
): PhotoBucketConfig | null {
  const value = (name: (typeof S3_VARIABLES)[number]) =>
    (input[name] ?? '').trim();
  const missing = S3_VARIABLES.filter((name) => !value(name));
  if (missing.length === S3_VARIABLES.length) return null;
  if (missing.length > 0) {
    throw new Error(
      `Photo bucket is incomplete: missing ${missing.join(', ')}`,
    );
  }
  return {
    endpoint: value('S3_ENDPOINT'),
    region: value('S3_REGION'),
    bucket: value('S3_BUCKET'),
    accessKeyId: value('S3_ACCESS_KEY_ID'),
    secretAccessKey: value('S3_SECRET_ACCESS_KEY'),
  };
}

type WompiEnvironment = 'test' | 'prod';

const WOMPI_KEYS = {
  WOMPI_PUBLIC_KEY: (e: WompiEnvironment) => `pub_${e}_`,
  WOMPI_INTEGRITY_SECRET: (e: WompiEnvironment) => `${e}_integrity_`,
  WOMPI_EVENTS_SECRET: (e: WompiEnvironment) => `${e}_events_`,
  WOMPI_PRIVATE_KEY: (e: WompiEnvironment) => `prv_${e}_`,
} as const;

type WompiKey = keyof typeof WOMPI_KEYS;

function wompiEnvironment(
  name: WompiKey,
  value: string,
): WompiEnvironment | null {
  for (const environment of ['test', 'prod'] as const) {
    const prefix = WOMPI_KEYS[name](environment);
    if (value.startsWith(prefix) && value.length > prefix.length) {
      return environment;
    }
  }
  return null;
}

function checkWompiKeys(
  keys: Partial<Record<WompiKey, string>>,
): 'sandbox' | 'production' {
  let expected: WompiEnvironment | null = null;
  for (const name of Object.keys(WOMPI_KEYS) as WompiKey[]) {
    const value = keys[name];
    if (!value) {
      throw new Error(`${name} is required when PAYMENT_GATEWAY=wompi`);
    }
    const environment = wompiEnvironment(name, value);
    if (!environment || (expected && environment !== expected)) {
      throw new Error(
        `${name} must be a Wompi key of the same environment as WOMPI_PUBLIC_KEY`,
      );
    }
    expected = environment;
  }
  return expected === 'prod' ? 'production' : 'sandbox';
}

export type Env = Omit<z.infer<typeof envSchema>, 'FEATURE_FLAGS'> & {
  FEATURE_FLAGS: FeatureFlagsConfig;
  LOG_LEVEL: LogLevel;
  WOMPI_ENVIRONMENT?: 'sandbox' | 'production';
  PHOTO_BUCKET: PhotoBucketConfig | null;
};

export function parseEnv(
  input: Record<string, string | undefined> = process.env,
): Env {
  const nodeEnv = input.NODE_ENV ?? 'development';
  const withTestDefaults =
    nodeEnv === 'test'
      ? {
          ...input,
          BETTER_AUTH_SECRET:
            input.BETTER_AUTH_SECRET ?? TEST_DEFAULTS.BETTER_AUTH_SECRET,
          BETTER_AUTH_URL:
            input.BETTER_AUTH_URL ?? TEST_DEFAULTS.BETTER_AUTH_URL,
          PAYMENT_WEBHOOK_TOKEN:
            input.PAYMENT_WEBHOOK_TOKEN ?? TEST_DEFAULTS.PAYMENT_WEBHOOK_TOKEN,
        }
      : input;

  if (nodeEnv === 'production') {
    for (const name of ['DATABASE_URL', 'CORS_ORIGIN'] as const) {
      if (!input[name]?.trim()) {
        throw new Error(`${name} is required in production`);
      }
    }
    for (const name of ['OTP_TEST_NUMBERS', 'OTP_TEST_CODE'] as const) {
      if (input[name] !== undefined) {
        throw new Error(`${name} must not be set in production`);
      }
    }
    if (input.CORS_ORIGIN?.trim() === '*') {
      throw new Error('CORS_ORIGIN must not be "*" in production');
    }
  }
  const parsed = envSchema.parse(withTestDefaults);

  const WOMPI_ENVIRONMENT =
    parsed.PAYMENT_GATEWAY === 'wompi' ? checkWompiKeys(parsed) : undefined;

  if (
    nodeEnv !== 'test' &&
    parsed.PAYMENT_GATEWAY === 'stub' &&
    !input.PAYMENT_WEBHOOK_TOKEN
  ) {
    throw new Error(
      'PAYMENT_WEBHOOK_TOKEN is required in ' +
        nodeEnv +
        ' environment. Set PAYMENT_WEBHOOK_TOKEN in your .env file.',
    );
  }

  if (parsed.RESEND_API_KEY) {
    for (const name of ['REFUND_NOTICE_FROM', 'REFUND_NOTICE_TO'] as const) {
      if (!parsed[name]) {
        throw new Error(`${name} is required when RESEND_API_KEY is set`);
      }
    }
  }

  if (parsed.OTP_TEST_NUMBERS.length > 0 && !parsed.OTP_TEST_CODE) {
    throw new Error('OTP_TEST_CODE is required when OTP_TEST_NUMBERS is set');
  }

  return {
    ...parsed,
    FEATURE_FLAGS: parseFeatureFlagsConfig(parsed.FEATURE_FLAGS),
    LOG_LEVEL: resolveLogLevel(input),
    PHOTO_BUCKET: photoBucketFromEnv(input),
    ...(WOMPI_ENVIRONMENT ? { WOMPI_ENVIRONMENT } : {}),
  };
}

export const env = parseEnv();
