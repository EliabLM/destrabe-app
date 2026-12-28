import { Router } from 'express';
import { UserRole } from '@destrabe/shared';
import type {
  CreateOperatorProfileInput,
  ListOperatorServicesQuery,
  UpdateOperatorProfileInput,
  UpdateLocationInput,
} from '@destrabe/shared';
import { requireAuth, requireRole, AuthedRequest } from '../middleware/auth';
import { requireFeature } from '../middleware/requireFeature';
import { validate } from '../middleware/validate';
import type { ValidatedRequest } from '../middleware/validate';
import {
  createOperatorProfileSchema,
  listOperatorServicesQuerySchema,
  updateLocationSchema,
  updateOperatorProfileSchema,
} from '@destrabe/shared';
import { ConflictError } from '../lib/errors';
import { lockActiveAccount } from '../services/accountDeletion';
import { maskListItem } from '../services/serviceAccess';
import { prisma } from '../lib/prisma';
import { toOperatorProfileView } from '../services/operatorPhoto';
import { photoStorageOf } from './photos.routes';
import {
  afterCursor,
  decodeListCursor,
  encodeListCursor,
} from '../lib/listCursor';

type OperatorRequest = AuthedRequest & ValidatedRequest;

export const operatorRouter = Router();

operatorRouter.use(requireAuth);

operatorRouter.post(
  '/profile',
  requireRole(UserRole.OPERATOR),
  validate(createOperatorProfileSchema, 'body'),
  async (req, res, next) => {
    try {
      const r = req as OperatorRequest;
      const user = r.user!;
      const data = r.validated!['body'] as CreateOperatorProfileInput;

      const profile = await prisma.$transaction(async (tx) => {
        await lockActiveAccount(tx, user.id);
        const existing = await tx.operatorProfile.findUnique({
          where: { userId: user.id },
        });
        if (existing) {
          throw new ConflictError(
            'Profile already exists',
            'PROFILE_ALREADY_EXISTS',
          );
        }

        return tx.operatorProfile.create({
          data: {
            userId: user.id,
            truckType: data.truckType,
            licensePlate: data.licensePlate,
            vehicleTypes: data.vehicleTypes,
            available: data.available ?? false,
            lastLatitude: data.lastLatitude ?? null,
            lastLongitude: data.lastLongitude ?? null,
          },
        });
      });

      res
        .status(201)
        .json(toOperatorProfileView(profile, photoStorageOf(req) !== null));
    } catch (err) {
      next(err);
    }
  },
);

operatorRouter.patch(
  '/profile',
  requireRole(UserRole.OPERATOR),
  validate(updateOperatorProfileSchema, 'body'),
  async (req, res, next) => {
    try {
      const r = req as OperatorRequest;
      const user = r.user!;
      const data = r.validated!['body'] as UpdateOperatorProfileInput;

      const updated = await prisma.$transaction(async (tx) => {
        await lockActiveAccount(tx, user.id);
        const existing = await tx.operatorProfile.findUnique({
          where: { userId: user.id },
          select: { id: true },
        });
        if (!existing) return null;
        return tx.operatorProfile.update({
          where: { userId: user.id },
          data: { vehicleTypes: data.vehicleTypes },
        });
      });

      if (!updated) {
        return res.status(404).json({
          error: 'Operator profile not found',
          code: 'NOT_FOUND',
        });
      }

      res
        .status(200)
        .json(toOperatorProfileView(updated, photoStorageOf(req) !== null));
    } catch (err) {
      next(err);
    }
  },
);

operatorRouter.patch(
  '/location',
  requireRole(UserRole.OPERATOR),
  validate(updateLocationSchema, 'body'),
  async (req, res, next) => {
    try {
      const r = req as OperatorRequest;
      const user = r.user!;
      const data = r.validated!['body'] as UpdateLocationInput;

      const updated = await prisma.$transaction(async (tx) => {
        await lockActiveAccount(tx, user.id);
        const existing = await tx.operatorProfile.findUnique({
          where: { userId: user.id },
        });
        if (!existing) return null;

        return tx.operatorProfile.update({
          where: { userId: user.id },
          data: {
            lastLatitude: data.lastLatitude,
            lastLongitude: data.lastLongitude,
            available: data.available ?? existing.available,
            lastSeenAt: new Date(),
          },
        });
      });

      if (!updated) {
        return res.status(404).json({
          error: 'Operator profile not found',
          code: 'NOT_FOUND',
        });
      }

      res
        .status(200)
        .json(toOperatorProfileView(updated, photoStorageOf(req) !== null));
    } catch (err) {
      next(err);
    }
  },
);

operatorRouter.get(
  '/services',
  requireRole(UserRole.OPERATOR),
  requireFeature('serviciosOperador'),
  validate(listOperatorServicesQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const r = req as OperatorRequest;
      const { limit, cursor, status } = r.validated![
        'query'
      ] as ListOperatorServicesQuery;
      const position = cursor ? decodeListCursor(cursor) : null;
      if (cursor && !position) {
        return res
          .status(400)
          .json({ error: 'Validation failed', code: 'VALIDATION_ERROR' });
      }
      const profile = await prisma.operatorProfile.findUnique({
        where: { userId: r.user!.id },
        select: { id: true },
      });
      if (!profile) return res.json({ items: [], nextCursor: null });

      const rows = await prisma.service.findMany({
        where: {
          assignedOperatorProfileId: profile.id,
          ...(status ? { status } : {}),
          ...(position ? afterCursor(position) : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        select: {
          id: true,
          type: true,
          status: true,
          originLat: true,
          originLng: true,
          originAddress: true,
          destLat: true,
          destLng: true,
          destAddress: true,
          description: true,
          vehicleType: true,
          vehicleDescription: true,
          createdAt: true,
          client: {
            select: { user: { select: { name: true, phoneNumber: true } } },
          },
          payment: { select: { status: true, amount: true } },
        },
      });
      const hasMore = rows.length > limit;
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      return res.json({
        items: page.map(maskListItem).map(({ client, createdAt, ...rest }) => ({
          ...rest,
          createdAt: createdAt.toISOString(),
          client: client.user,
        })),
        nextCursor: hasMore && last ? encodeListCursor(last) : null,
      });
    } catch (err) {
      next(err);
    }
  },
);
