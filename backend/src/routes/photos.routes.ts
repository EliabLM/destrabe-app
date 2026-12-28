import express, { Router } from 'express';
import type { ErrorRequestHandler, Request, RequestHandler } from 'express';
import {
  MAX_PHOTO_BYTES,
  MAX_SERVICE_PHOTOS,
  UserRole,
  type PhotoConfig,
} from '@destrabe/shared';
import {
  requireAuth,
  requireRole,
  type AuthedRequest,
} from '../middleware/auth';
import { prisma } from '../lib/prisma';
import type { PhotoStorage } from '../lib/photoStorage';
import { InvalidImageError } from '../lib/photoImage';
import { canSeePhotos } from '../services/serviceAccess';
import {
  findOperatorViewer,
  receivesVehicle,
} from '../services/operatorVehicles';
import {
  addServicePhoto,
  assertCanAddPhoto,
  findOwnedService,
  PhotosUnavailableError,
  removeServicePhoto,
  reservePhotoUpload,
} from '../services/servicePhotos';

export function photoStorageOf(req: Request): PhotoStorage | null {
  return (req.app.locals.photoStorage as PhotoStorage | null) ?? null;
}

function requireStorage(req: Request): PhotoStorage {
  const storage = photoStorageOf(req);
  if (!storage) throw new PhotosUnavailableError();
  return storage;
}

const notFound = { error: 'Not Found', code: 'NOT_FOUND' } as const;

const readPhotoBody = express.raw({ type: () => true, limit: MAX_PHOTO_BYTES });

const tooLarge: ErrorRequestHandler = (err, _req, res, next) => {
  if ((err as { type?: string }).type === 'entity.too.large') {
    return res.status(413).json({
      error: 'La foto pasa del tamaño máximo',
      code: 'PHOTO_TOO_LARGE',
    });
  }
  next(err);
};

const checkUpload: RequestHandler = async (req, res, next) => {
  try {
    requireStorage(req);
    const user = (req as AuthedRequest).user!;
    const service = await findOwnedService(req.params.id as string, user.id);
    if (!service) return res.status(404).json(notFound);
    assertCanAddPhoto(service);
    await reservePhotoUpload(user.id);
    next();
  } catch (err) {
    next(err);
  }
};

const savePhoto: RequestHandler = async (req, res, next) => {
  try {
    if (!Buffer.isBuffer(req.body)) throw new InvalidImageError();
    const photo = await addServicePhoto(requireStorage(req), {
      serviceId: req.params.id as string,
      userId: (req as AuthedRequest).user!.id,
      body: req.body,
    });
    res.status(201).json(photo);
  } catch (err) {
    next(err);
  }
};

export const photosRouter = Router();

photosRouter.get('/api/photos', requireAuth, (req, res) => {
  const config: PhotoConfig = {
    available: photoStorageOf(req) !== null,
    maxPerService: MAX_SERVICE_PHOTOS,
    maxBytes: MAX_PHOTO_BYTES,
  };
  res.json(config);
});

photosRouter.post(
  '/services/:id/photos',
  requireAuth,
  requireRole(UserRole.CLIENT),
  checkUpload,
  readPhotoBody,
  tooLarge,
  savePhoto,
);

photosRouter.delete(
  '/services/:id/photos/:photoId',
  requireAuth,
  requireRole(UserRole.CLIENT),
  async (req, res, next) => {
    try {
      const storage = requireStorage(req);
      const serviceId = req.params.id as string;
      const owned = await findOwnedService(
        serviceId,
        (req as AuthedRequest).user!.id,
      );
      if (!owned) return res.status(404).json(notFound);
      const removed = await removeServicePhoto(storage, {
        serviceId,
        photoId: req.params.photoId as string,
      });
      if (!removed) return res.status(404).json(notFound);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);

photosRouter.get(
  '/services/:id/photos/:photoId',
  requireAuth,
  async (req, res, next) => {
    try {
      const storage = photoStorageOf(req);
      if (!storage) return res.status(404).json(notFound);
      const user = (req as AuthedRequest).user!;
      const photo = await prisma.servicePhoto.findFirst({
        where: {
          id: req.params.photoId as string,
          serviceId: req.params.id as string,
        },
        select: {
          id: true,
          key: true,
          service: {
            select: {
              status: true,
              expiresAt: true,
              vehicleType: true,
              assignedOperatorProfileId: true,
              client: { select: { userId: true } },
            },
          },
        },
      });
      if (!photo) return res.status(404).json(notFound);
      const viewer =
        user.role === UserRole.OPERATOR
          ? await findOperatorViewer(user.id, {
              id: req.params.id as string,
              vehicleType: photo.service.vehicleType,
            })
          : null;
      const allowed = canSeePhotos(photo.service, {
        role: user.role,
        isOwner: photo.service.client.userId === user.id,
        operatorProfileId: viewer?.id ?? null,
        receives:
          viewer?.receives ?? receivesVehicle([], photo.service.vehicleType),
      });
      if (!allowed) return res.status(404).json(notFound);

      const etag = `"${photo.id}"`;
      res.set('Cache-Control', 'private, no-cache');
      res.set('ETag', etag);
      if (req.get('If-None-Match') === etag) return res.status(304).end();

      const data = await storage.get(photo.key);
      if (!data) return res.status(404).json(notFound);
      res.type('image/jpeg').send(data);
    } catch (err) {
      next(err);
    }
  },
);
