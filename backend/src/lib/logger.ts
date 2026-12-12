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
  const prop = /^[A-Za-z_$][\w$]*$/.test(key) ? `.${key}` : `["${key}"]`;
  return [`*${prop}`, `*.*${prop}`];
}).concat(SENSITIVE_KEYS.filter((key) => !key.includes('-')));

const PHONE_IN_TEXT = /\+?\d{10,15}/g;

export function maskPhonesInText(text: string): string {
  return text.replace(PHONE_IN_TEXT, (match) => maskPhone(match));
}

export function serializeError(err: unknown) {
  const base = (
    err instanceof Error ? pino.stdSerializers.err(err) : err
  ) as pino.SerializedError;
  if (!base || typeof base !== 'object') return base;
  return {
    ...base,
    message:
      typeof base.message === 'string'
        ? maskPhonesInText(base.message)
        : base.message,
    stack:
      typeof base.stack === 'string'
        ? maskPhonesInText(base.stack)
        : base.stack,
  };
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
