import { z } from 'zod';

export const LOG_LEVELS = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
] as const;

export const logLevelSchema = z.enum(LOG_LEVELS);

export type LogLevel = z.infer<typeof logLevelSchema>;

export function resolveLogLevel(
  input: Record<string, string | undefined> = process.env,
): LogLevel {
  const raw = input.LOG_LEVEL?.trim();
  if (raw) {
    const parsed = logLevelSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(`LOG_LEVEL must be one of: ${LOG_LEVELS.join(', ')}`);
    }
    return parsed.data;
  }
  return input.NODE_ENV === 'test' ? 'silent' : 'info';
}
