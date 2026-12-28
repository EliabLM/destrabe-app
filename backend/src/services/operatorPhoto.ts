import { randomUUID } from 'node:crypto';
import { UserRole } from '@destrabe/shared';
import { ConflictError } from '../lib/errors';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { OPERATOR_PHOTO_PREFIX, type PhotoStorage } from '../lib/photoStorage';
import { reencodePhoto } from '../lib/photoImage';
import { lockActiveAccount } from './accountDeletion';

const log = logger.child({ module: 'operatorPhoto' });

const PHOTO_CONTENT_TYPE = 'image/jpeg';

export function operatorPhotoKey(profileId: string): string {
  return `${OPERATOR_PHOTO_PREFIX}${profileId}/${randomUUID()}.jpg`;
}

export function hasOperatorPhoto(
  profile: { photoKey: string | null },
  storageAvailable: boolean,
): boolean {
  return storageAvailable && profile.photoKey !== null;
}

export function operatorPhotoVersion(
  profile: { photoKey: string | null },
  storageAvailable: boolean,
): string | null {
  if (!hasOperatorPhoto(profile, storageAvailable)) return null;
  return profile
    .photoKey!.split('/')
    .pop()!
    .replace(/\.jpg$/, '');
}

export function toOperatorProfileView<
  T extends { photoUrl: string | null; photoKey: string | null },
>(profile: T, storageAvailable: boolean) {
  const { photoUrl: _url, photoKey: _key, ...rest } = profile;
  return {
    ...rest,
    hasPhoto: hasOperatorPhoto(profile, storageAvailable),
    photoVersion: operatorPhotoVersion(profile, storageAvailable),
  };
}

export async function findOperatorProfileOfUser(userId: string) {
  return prisma.operatorProfile.findUnique({
    where: { userId },
    select: { id: true, photoKey: true },
  });
}

async function replaceKey(
  userId: string,
  profileId: string,
  next: string | null,
): Promise<string | null> {
  return prisma.$transaction(async (tx) => {
    await lockActiveAccount(tx, userId);
    const [current] = await tx.$queryRaw<{ photoKey: string | null }[]>`
      SELECT "photoKey" FROM "OperatorProfile"
      WHERE id = ${profileId} FOR UPDATE`;
    if (!current) throw new ConflictError('El perfil ya no existe');
    await tx.operatorProfile.update({
      where: { id: profileId },
      data: { photoKey: next },
    });
    if (current.photoKey && current.photoKey !== next) {
      await tx.photoDeletion.upsert({
        where: { key: current.photoKey },
        create: { key: current.photoKey },
        update: {},
      });
    }
    return current.photoKey;
  });
}

async function dropOldObject(storage: PhotoStorage, key: string | null) {
  if (!key) return;
  try {
    await storage.delete(key);
    await prisma.photoDeletion.deleteMany({ where: { key } });
  } catch (err) {
    log.warn({ err, key }, 'old operator photo left for the cleanup job');
  }
}

export async function setOperatorPhoto(
  storage: PhotoStorage,
  input: { userId: string; profileId: string; body: Buffer },
): Promise<string> {
  const data = await reencodePhoto(input.body);
  const key = operatorPhotoKey(input.profileId);
  await storage.put(key, data, PHOTO_CONTENT_TYPE);
  let previous: string | null;
  try {
    previous = await replaceKey(input.userId, input.profileId, key);
  } catch (err) {
    try {
      await storage.delete(key);
    } catch (deleteErr) {
      log.warn({ err: deleteErr, key }, 'operator photo left in bucket');
    }
    throw err;
  }
  await dropOldObject(storage, previous);
  return key;
}

export async function removeOperatorPhoto(
  storage: PhotoStorage,
  input: { userId: string; profileId: string },
): Promise<void> {
  const previous = await replaceKey(input.userId, input.profileId, null);
  await dropOldObject(storage, previous);
}

export async function findVisibleOperatorPhoto(
  operatorId: string,
  viewer: { id: string; role: string },
): Promise<{ id: string; key: string } | null> {
  const base = { id: operatorId, photoKey: { not: null } };
  let access;
  if (viewer.role === UserRole.ADMIN) {
    access = {};
  } else if (viewer.role === UserRole.OPERATOR) {
    access = { userId: viewer.id };
  } else if (viewer.role === UserRole.CLIENT) {
    access = {
      OR: [
        { quotes: { some: { service: { client: { userId: viewer.id } } } } },
        { assignedServices: { some: { client: { userId: viewer.id } } } },
      ],
    };
  } else {
    return null;
  }
  const profile = await prisma.operatorProfile.findFirst({
    where: { ...base, ...access },
    select: { id: true, photoKey: true },
  });
  return profile?.photoKey ? { id: profile.id, key: profile.photoKey } : null;
}
