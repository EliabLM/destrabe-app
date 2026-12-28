import { randomUUID } from 'node:crypto';
import { MAX_SERVICE_PHOTOS } from '@destrabe/shared';
import { env } from '../lib/env';
import { ConflictError } from '../lib/errors';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import type { PhotoStorage } from '../lib/photoStorage';
import { reencodePhoto } from '../lib/photoImage';
import { lockActiveAccount } from './accountDeletion';
import { isOpenForQuotes } from './serviceAccess';

const log = logger.child({ module: 'servicePhotos' });

const HOUR_MS = 60 * 60 * 1000;
const LOG_RETENTION_MS = 24 * HOUR_MS;
const UPLOAD_LOCK_CLASS = 4_205_293;
const PHOTO_CONTENT_TYPE = 'image/jpeg';

export class PhotosUnavailableError extends Error {
  status = 503;
  code = 'PHOTOS_UNAVAILABLE';

  constructor() {
    super('No hay fotos disponibles en este servidor');
    this.name = 'PhotosUnavailableError';
  }
}

export class TooManyPhotoUploadsError extends Error {
  status = 429;
  code = 'TOO_MANY_PHOTO_UPLOADS';

  constructor() {
    super('Ha subido demasiadas fotos. Espere un poco antes de subir otra.');
    this.name = 'TooManyPhotoUploadsError';
  }
}

export const photosLockedError = () =>
  new ConflictError(
    'Las fotos solo se cambian mientras la solicitud recibe cotizaciones',
    'PHOTOS_LOCKED',
  );

export const photoLimitError = () =>
  new ConflictError(
    `La solicitud ya tiene ${MAX_SERVICE_PHOTOS} fotos`,
    'PHOTO_LIMIT_REACHED',
  );

export const SERVICE_PHOTO_PREFIX = 'service-photos/';

export function photoKey(serviceId: string, photoId: string): string {
  return `${SERVICE_PHOTO_PREFIX}${serviceId}/${photoId}.jpg`;
}

export interface OwnedService {
  id: string;
  status: string;
  expiresAt: Date;
}

export async function findOwnedService(
  serviceId: string,
  userId: string,
): Promise<(OwnedService & { photoCount: number }) | null> {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
    select: {
      id: true,
      status: true,
      expiresAt: true,
      client: { select: { userId: true } },
      _count: { select: { photos: true } },
    },
  });
  if (!service || service.client.userId !== userId) return null;
  return {
    id: service.id,
    status: service.status,
    expiresAt: service.expiresAt,
    photoCount: service._count.photos,
  };
}

export function assertCanAddPhoto(service: {
  status: string;
  expiresAt: Date;
  photoCount: number;
}): void {
  if (!isOpenForQuotes(service)) throw photosLockedError();
  if (service.photoCount >= MAX_SERVICE_PHOTOS) throw photoLimitError();
}

export async function reservePhotoUpload(userId: string): Promise<void> {
  const allowed = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(${UPLOAD_LOCK_CLASS}::int, hashtext(${userId}))`;
    const now = Date.now();
    await tx.photoUploadLog.deleteMany({
      where: { userId, createdAt: { lt: new Date(now - LOG_RETENTION_MS) } },
    });
    const recent = await tx.photoUploadLog.count({
      where: { userId, createdAt: { gte: new Date(now - HOUR_MS) } },
    });
    if (recent >= env.PHOTO_UPLOADS_PER_HOUR) return false;
    await tx.photoUploadLog.create({ data: { userId } });
    return true;
  });
  if (!allowed) throw new TooManyPhotoUploadsError();
}

export async function addServicePhoto(
  storage: PhotoStorage,
  input: { serviceId: string; userId: string; body: Buffer },
): Promise<{ id: string }> {
  const data = await reencodePhoto(input.body);
  const id = randomUUID();
  const key = photoKey(input.serviceId, id);
  await storage.put(key, data, PHOTO_CONTENT_TYPE);
  try {
    await prisma.$transaction(async (tx) => {
      await lockActiveAccount(tx, input.userId);
      const [service] = await tx.$queryRaw<
        { status: string; expiresAt: Date }[]
      >`SELECT status::text AS status, "expiresAt"
        FROM "Service" WHERE id = ${input.serviceId} FOR UPDATE`;
      if (!service) throw photosLockedError();
      const photoCount = await tx.servicePhoto.count({
        where: { serviceId: input.serviceId },
      });
      assertCanAddPhoto({ ...service, photoCount });
      await tx.servicePhoto.create({
        data: { id, serviceId: input.serviceId, key },
      });
    });
  } catch (err) {
    await deleteObject(storage, key);
    throw err;
  }
  return { id };
}

export async function removeServicePhoto(
  storage: PhotoStorage,
  input: { serviceId: string; photoId: string },
): Promise<boolean> {
  const key = await prisma.$transaction(async (tx) => {
    const [service] = await tx.$queryRaw<
      { status: string; expiresAt: Date }[]
    >`SELECT status::text AS status, "expiresAt"
      FROM "Service" WHERE id = ${input.serviceId} FOR UPDATE`;
    const photo = await tx.servicePhoto.findFirst({
      where: { id: input.photoId, serviceId: input.serviceId },
      select: { key: true },
    });
    if (!service || !photo) return null;
    if (!isOpenForQuotes(service)) throw photosLockedError();
    await tx.servicePhoto.delete({ where: { id: input.photoId } });
    return photo.key;
  });
  if (!key) return false;
  await deleteObject(storage, key);
  return true;
}

async function deleteObject(storage: PhotoStorage, key: string) {
  try {
    await storage.delete(key);
  } catch (err) {
    log.warn({ err, key }, 'photo object left in bucket');
  }
}
