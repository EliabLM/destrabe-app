import { logger } from '../lib/logger';
import { sendRefundCaseNotices } from '../services/refundCaseNotice';
import { startPeriodicJob, type PeriodicJob } from './periodic';

const log = logger.child({ module: 'refundCaseNotice' });

export const REFUND_NOTICE_EVERY_MS = 30_000;

export function startRefundCaseNotices(
  intervalMs: number,
  run: (signal: AbortSignal) => Promise<unknown> = (signal) =>
    sendRefundCaseNotices({ signal }),
): PeriodicJob {
  return startPeriodicJob(
    intervalMs,
    run,
    log,
    'refund_case_notice_sweep_failed',
    'refund case notice sweep failed',
  );
}
