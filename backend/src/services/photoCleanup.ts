import type { Prisma } from '@prisma/client';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import type { PhotoStorage } from '../lib/photoStorage';
import { SERVICE_PHOTO_PREFIX } from './servicePhotos';

const log = logger.child({ module: 'photoCleanup' });

const DAY_MS = 24 * 60 * 60 * 1000;
export const PHOTO_RETENTION_DAYS = 90;
export const ORPHAN_GRACE_MS = 60 * 60 * 1000;
const DELETIONS_PER_PASS = 200;

type Db = Prisma.TransactionClient | typeof prisma;

export async function queueExpiredPhotos(now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - PHOTO_RETENTION_DAYS * DAY_MS);
  return prisma.$executeRaw`
    WITH gone AS (
      DELETE FROM "ServicePhoto" AS p
      USING "Service" AS s
      WHERE p."serviceId" = s.id
        AND s.status IN ('COMPLETED'::"ServiceStatus", 'CANCELLED'::"ServiceStatus")
        AND s."updatedAt" <= ${cutoff}
      RETURNING p.key
    )
    INSERT INTO "PhotoDeletion" (key)
    SELECT key FROM gone
    ON CONFLICT (key) DO NOTHING`;
}

export async function queueClientPhotos(
  db: Db,
  clientProfileId: string,
): Promise<number> {
  return db.$executeRaw`
    WITH gone AS (
      DELETE FROM "ServicePhoto" AS p
      USING "Service" AS s
      WHERE p."serviceId" = s.id AND s."clientProfileId" = ${clientProfileId}
      RETURNING p.key
    )
    INSERT INTO "PhotoDeletion" (key)
    SELECT key FROM gone
    ON CONFLICT (key) DO NOTHING`;
}

async function drainDeletions(
  storage: PhotoStorage,
  signal: AbortSignal | undefined,
): Promise<void> {
  const pending = await prisma.photoDeletion.findMany({
    orderBy: { createdAt: 'asc' },
    take: DELETIONS_PER_PASS,
    select: { key: true },
  });
  for (const { key } of pending) {
    if (signal?.aborted) return;
    try {
      await storage.delete(key);
    } catch (err) {
      log.warn(
        { event: 'photo_deletion_retry', err, pending: pending.length },
        'photo deletion will be retried',
      );
      return;
    }
    await prisma.photoDeletion.delete({ where: { key } });
  }
}

async function removeOrphans(
  storage: PhotoStorage,
  now: Date,
  signal: AbortSignal | undefined,
): Promise<void> {
  if (signal?.aborted) return;
  let stored;
  try {
    stored = await storage.list(SERVICE_PHOTO_PREFIX);
  } catch (err) {
    log.warn({ event: 'photo_orphan_scan_failed', err }, 'orphan scan failed');
    return;
  }
  const oldEnough = now.getTime() - ORPHAN_GRACE_MS;
  const candidates = stored
    .filter((object) => object.lastModified.getTime() <= oldEnough)
    .map((object) => object.key);
  if (candidates.length === 0) return;
  const registered = new Set(
    (
      await prisma.servicePhoto.findMany({
        where: { key: { in: candidates } },
        select: { key: true },
      })
    ).map((photo) => photo.key),
  );
  for (const key of candidates) {
    if (registered.has(key)) continue;
    if (signal?.aborted) return;
    try {
      await storage.delete(key);
    } catch (err) {
      log.warn({ event: 'photo_orphan_retry', err }, 'orphan left for later');
      return;
    }
    log.info({ event: 'photo_orphan_removed', key }, 'orphan photo removed');
  }
}

export async function cleanUpPhotos(input: {
  storage: PhotoStorage;
  now?: Date;
  signal?: AbortSignal;
}): Promise<void> {
  const now = input.now ?? new Date();
  const queued = await queueExpiredPhotos(now);
  if (queued > 0) {
    log.info({ event: 'photos_expired', count: queued }, 'expired photos');
  }
  await drainDeletions(input.storage, input.signal);
  await removeOrphans(input.storage, now, input.signal);
}
