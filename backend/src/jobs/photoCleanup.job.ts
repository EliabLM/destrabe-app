import { logger } from '../lib/logger';
import type { PhotoStorage } from '../lib/photoStorage';
import { cleanUpPhotos } from '../services/photoCleanup';
import { startPeriodicJob, type PeriodicJob } from './periodic';

const log = logger.child({ module: 'photoCleanup' });

export const PHOTO_CLEANUP_EVERY_MS = 15 * 60 * 1000;

export function startPhotoCleanup(
  storage: PhotoStorage,
  intervalMs: number,
  run: (signal: AbortSignal) => Promise<unknown> = (signal) =>
    cleanUpPhotos({ storage, signal }),
): PeriodicJob {
  return startPeriodicJob(
    intervalMs,
    run,
    log,
    'photo_cleanup_failed',
    'photo cleanup failed',
  );
}
