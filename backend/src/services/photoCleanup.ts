import type { Prisma } from '@prisma/client';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import {
  OPERATOR_PHOTO_PREFIX,
  SERVICE_PHOTO_PREFIX,
  type PhotoStorage,
} from '../lib/photoStorage';

const log = logger.child({ module: 'photoCleanup' });

const DAY_MS = 24 * 60 * 60 * 1000;
export const PHOTO_RETENTION_DAYS = 90;
export const ORPHAN_GRACE_MS = 60 * 60 * 1000;
const DELETIONS_PER_PASS = 200;
const MAX_FAILURES_IN_A_ROW = 5;
export const MAX_ORPHANS_PER_PASS = 20;
const SMALL_ORPHAN_BATCH = 3;
const MAX_ORPHAN_SHARE = 0.5;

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
  now: Date,
  signal: AbortSignal | undefined,
): Promise<void> {
  const pending = await prisma.photoDeletion.findMany({
    where: { nextAttemptAt: { lte: now } },
    orderBy: [{ nextAttemptAt: 'asc' }, { createdAt: 'asc' }],
    take: DELETIONS_PER_PASS,
    select: { key: true },
  });
  let failures = 0;
  for (const { key } of pending) {
    if (signal?.aborted || failures >= MAX_FAILURES_IN_A_ROW) return;
    try {
      await storage.delete(key);
    } catch (err) {
      failures += 1;
      log.warn(
        { event: 'photo_deletion_retry', err, key },
        'photo deletion will be retried',
      );
      await prisma.photoDeletion.updateMany({
        where: { key },
        data: { nextAttemptAt: now },
      });
      continue;
    }
    failures = 0;
    await prisma.photoDeletion.deleteMany({ where: { key } });
  }
}

export function orphanGuardTripped(orphans: number, listed: number): boolean {
  if (orphans > MAX_ORPHANS_PER_PASS) return true;
  return orphans > SMALL_ORPHAN_BATCH && orphans / listed > MAX_ORPHAN_SHARE;
}

type RegisteredKeys = (keys: string[]) => Promise<Set<string>>;

const servicePhotoKeys: RegisteredKeys = async (keys) =>
  new Set(
    (
      await prisma.servicePhoto.findMany({
        where: { key: { in: keys } },
        select: { key: true },
      })
    ).map((photo) => photo.key),
  );

const operatorPhotoKeys: RegisteredKeys = async (keys) =>
  new Set(
    (
      await prisma.operatorProfile.findMany({
        where: { photoKey: { in: keys } },
        select: { photoKey: true },
      })
    ).flatMap((profile) => (profile.photoKey ? [profile.photoKey] : [])),
  );

async function removeOrphans(
  storage: PhotoStorage,
  now: Date,
  signal: AbortSignal | undefined,
  prefix: string,
  registeredKeys: RegisteredKeys,
): Promise<void> {
  if (signal?.aborted) return;
  let stored;
  try {
    stored = await storage.list(prefix);
  } catch (err) {
    log.warn({ event: 'photo_orphan_scan_failed', err }, 'orphan scan failed');
    return;
  }
  const oldEnough = now.getTime() - ORPHAN_GRACE_MS;
  const candidates = stored
    .filter((object) => object.lastModified.getTime() <= oldEnough)
    .map((object) => object.key);
  if (candidates.length === 0) return;
  const registered = await registeredKeys(candidates);
  const orphans = candidates.filter((key) => !registered.has(key));
  if (orphans.length === 0) return;
  if (orphanGuardTripped(orphans.length, stored.length)) {
    log.error(
      {
        event: 'photo_orphan_guard',
        prefix,
        orphans: orphans.length,
        listed: stored.length,
      },
      'too many photos without a record; none deleted',
    );
    return;
  }
  let failures = 0;
  for (const key of orphans) {
    if (signal?.aborted || failures >= MAX_FAILURES_IN_A_ROW) return;
    try {
      await storage.delete(key);
    } catch (err) {
      failures += 1;
      log.warn(
        { event: 'photo_orphan_retry', err, key },
        'orphan left for later',
      );
      continue;
    }
    failures = 0;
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
  await drainDeletions(input.storage, now, input.signal);
  await removeOrphans(
    input.storage,
    now,
    input.signal,
    SERVICE_PHOTO_PREFIX,
    servicePhotoKeys,
  );
  await removeOrphans(
    input.storage,
    now,
    input.signal,
    OPERATOR_PHOTO_PREFIX,
    operatorPhotoKeys,
  );
}
