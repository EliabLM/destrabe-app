import { z } from 'zod';

/** Niveles de pino aceptados en `LOG_LEVEL` (#66). */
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

/**
 * Nivel efectivo: `LOG_LEVEL` si viene; si no, `info` (`silent` en pruebas).
 * Vive aparte de `env.ts` para que `logger.ts` lo use sin ciclo de imports
 * (`env` carga `featureFlagsConfig`, que registra avisos con el logger).
 */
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
