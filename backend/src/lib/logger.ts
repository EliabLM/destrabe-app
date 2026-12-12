import pino, { type DestinationStream, type Logger } from 'pino';
import { resolveLogLevel } from './logLevel';
import { maskPhone } from './logMask';

const SENSITIVE_KEYS = [
  'authorization',
  'cookie',
  'set-cookie',
  'x-webhook-token',
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'otp',
  'otpCode',
  'phone',
  'phoneNumber',
];

export const REDACT_PATHS = SENSITIVE_KEYS.flatMap((key) => {
  const plain = /^[A-Za-z_$][\w$]*$/.test(key);
  const prop = plain ? `.${key}` : `["${key}"]`;
  return [plain ? key : prop, `*${prop}`, `*.*${prop}`];
});

const PHONE_IN_TEXT = /\+?\d{10,15}/g;
const HEX_SECRET_IN_TEXT = /(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/gi;

export function maskPhonesInText(text: string): string {
  return text.replace(PHONE_IN_TEXT, (match) => maskPhone(match));
}

function maskDeep(value: unknown, ancestors = new Set<object>()): unknown {
  if (typeof value === 'string') {
    return maskPhonesInText(value.replace(HEX_SECRET_IN_TEXT, '[REDACTED]'));
  }
  if (!value || typeof value !== 'object') return value;
  if (ancestors.has(value)) return '[Circular]';
  const json = (value as { toJSON?: unknown }).toJSON;
  if (typeof json === 'function') {
    return maskDeep(json.call(value), ancestors);
  }
  ancestors.add(value);
  const masked = Array.isArray(value)
    ? value.map((item) => maskDeep(item, ancestors))
    : Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
          key,
          maskDeep(item, ancestors),
        ]),
      );
  ancestors.delete(value);
  return masked;
}

export function serializeError(err: unknown) {
  return maskDeep(
    err instanceof Error ? pino.stdSerializers.err(err) : err,
  ) as pino.SerializedError;
}

export interface LoggerOptions {
  level?: string;
  destination?: DestinationStream;
}

export function createLogger(options: LoggerOptions = {}): Logger {
  return pino(
    {
      level: options.level ?? 'info',
      base: { service: 'destrabe-backend' },
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
      serializers: { err: serializeError, error: serializeError },
    },
    options.destination,
  );
}

export const logger = createLogger({ level: resolveLogLevel() });
