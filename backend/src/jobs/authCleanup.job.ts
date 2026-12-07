import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';
import { startPeriodicJob, type PeriodicJob } from './periodic';

/**
 * Limpieza de `Verification` y `Session` caducadas (#25). Better Auth no las
 * borra: sin esto las tablas solo crecen. Una fila caducada ya no sirve para
 * nada (la sesión o el código no se aceptan), así que borrarla es seguro.
 */

const log = logger.child({ module: 'authCleanup' });

/** Cada hora. */
export const AUTH_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

export interface AuthCleanupResult {
  verifications: number;
  sessions: number;
}

export async function purgeExpiredAuthRecords(
  now: Date = new Date(),
): Promise<AuthCleanupResult> {
  const where = { expiresAt: { lt: now } };
  const [verifications, sessions] = await Promise.all([
    prisma.verification.deleteMany({ where }),
    prisma.session.deleteMany({ where }),
  ]);
  const result = {
    verifications: verifications.count,
    sessions: sessions.count,
  };
  if (result.verifications > 0 || result.sessions > 0) {
    log.info({ event: 'auth_cleanup', ...result }, 'expired auth rows purged');
  }
  return result;
}

export type AuthCleanup = PeriodicJob;

/** Corre al arrancar y cada `intervalMs`; ver `startPeriodicJob`. */
export function startAuthCleanup(
  intervalMs: number = AUTH_CLEANUP_INTERVAL_MS,
  run: () => Promise<unknown> = () => purgeExpiredAuthRecords(),
): AuthCleanup {
  return startPeriodicJob(
    intervalMs,
    run,
    log,
    'auth_cleanup_failed',
    'auth cleanup failed',
  );
}
