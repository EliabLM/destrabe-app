import { logger } from '../lib/logger';
import { checkOpenAttempts } from '../services/paymentCheck';
import { startPeriodicJob, type PeriodicJob } from './periodic';

const log = logger.child({ module: 'paymentCheck' });

export const PAYMENT_CHECK_EVERY_MS = 15_000;

export function startPaymentCheck(
  intervalMs: number,
  run: (signal: AbortSignal) => Promise<unknown> = (signal) =>
    checkOpenAttempts({ signal }),
): PeriodicJob {
  return startPeriodicJob(
    intervalMs,
    run,
    log,
    'payment_check_sweep_failed',
    'payment check sweep failed',
  );
}
