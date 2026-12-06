import { Router } from 'express';
import { UserRole } from '@destrabe/shared';
import type {
  CreateOperatorProfileInput,
  ListOperatorServicesQuery,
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
} from '@destrabe/shared';
import { prisma } from '../lib/prisma';
import {
  afterCursor,
  decodeListCursor,
  encodeListCursor,
} from '../lib/listCursor';

/**
 * Operator routes — cambio-008 / D1-D2 / REQ-OP-001, REQ-OP-002.
 *
 * 3 endpoints bajo requireAuth + requireRole(OPERATOR):
 *   POST /api/operator/profile       — crear perfil (201) o 409 si ya existe
 *   PATCH /api/operator/location     — actualizar ubicación (200) o 404 si no hay perfil
 *   GET /api/operator/services       — servicios asignados, paginados (#17)
 */

type OperatorRequest = AuthedRequest & ValidatedRequest;

export const operatorRouter = Router();

// ─── All routes require authentication ───────────────────────────────────────

operatorRouter.use(requireAuth);

// ─── POST /api/operator/profile — Create profile ────────────────────────────

operatorRouter.post(
  '/profile',
  requireRole(UserRole.OPERATOR),
  validate(createOperatorProfileSchema, 'body'),
  async (req, res, next) => {
    try {
      const r = req as OperatorRequest;
      const user = r.user!;
      const data = r.validated!['body'] as CreateOperatorProfileInput;

      // REQ-OP-001: Check if profile already exists
      const existing = await prisma.operatorProfile.findUnique({
        where: { userId: user.id },
      });
      if (existing) {
        return res.status(409).json({
          error: 'Profile already exists',
          code: 'PROFILE_ALREADY_EXISTS',
        });
      }

      // REQ-OP-001: Create profile
      const profile = await prisma.operatorProfile.create({
        data: {
          userId: user.id,
          truckType: data.truckType,
          licensePlate: data.licensePlate,
          photoUrl: data.photoUrl ?? null,
          available: data.available ?? false,
          lastLatitude: data.lastLatitude ?? null,
          lastLongitude: data.lastLongitude ?? null,
        },
      });

      res.status(201).json(profile);
    } catch (err) {
      next(err);
    }
  },
);

// ─── PATCH /api/operator/location — Update location ──────────────────────────

operatorRouter.patch(
  '/location',
  requireRole(UserRole.OPERATOR),
  validate(updateLocationSchema, 'body'),
  async (req, res, next) => {
    try {
      const r = req as OperatorRequest;
      const user = r.user!;
      const data = r.validated!['body'] as UpdateLocationInput;

      // REQ-OP-002: Check profile exists
      const existing = await prisma.operatorProfile.findUnique({
        where: { userId: user.id },
      });
      if (!existing) {
        return res.status(404).json({
          error: 'Operator profile not found',
          code: 'NOT_FOUND',
        });
      }

      // REQ-OP-002: Update location + lastSeenAt
      const updated = await prisma.operatorProfile.update({
        where: { userId: user.id },
        data: {
          lastLatitude: data.lastLatitude,
          lastLongitude: data.lastLongitude,
          available: data.available ?? existing.available,
          lastSeenAt: new Date(),
        },
      });

      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /api/operator/services — Servicios asignados (#17) ─────────────────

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
      // REQ-OS-003: la identidad sale solo de la sesión.
      const profile = await prisma.operatorProfile.findUnique({
        where: { userId: r.user!.id },
        select: { id: true },
      });
      if (!profile) return res.json({ items: [], nextCursor: null });

      // REQ-OS-005: mismo keyset que GET /services.
      const rows = await prisma.service.findMany({
        where: {
          assignedOperatorProfileId: profile.id,
          ...(status ? { status } : {}),
          ...(position ? afterCursor(position) : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        // REQ-OS-004: selección explícita; del cliente solo nombre y teléfono.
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
        items: page.map(({ client, createdAt, ...rest }) => ({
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
