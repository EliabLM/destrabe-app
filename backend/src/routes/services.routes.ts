import { Router } from 'express';
import { ServiceStatus, ServiceType, UserRole } from '@destrabe/shared';
import type { ServiceStatus as ServiceStatusEnum } from '@destrabe/shared';
import { requireAuth, requireRole, AuthedRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import type { ValidatedRequest } from '../middleware/validate';
import {
  createServiceSchema,
  NEARBY_MAX_RADIUS_KM,
  NEARBY_MAX_RESULTS,
  nearbyServicesQuerySchema,
  listServicesQuerySchema,
  updateServiceStatusSchema,
} from '@destrabe/shared';
import { prisma } from '../lib/prisma';
import {
  afterCursor,
  decodeListCursor,
  encodeListCursor,
} from '../lib/listCursor';
import { env } from '../lib/env';
import { assertTransition, ConflictError } from '../services/serviceMachine';
import { isFeatureEnabled } from '../lib/featureFlags';
import { PaymentPendingError } from '../services/paymentGateway';
import { lockActiveAccount } from '../services/accountDeletion';
import { isOpenForQuotes, toOperatorPreview } from '../services/serviceAccess';

type ServiceRequest = AuthedRequest & ValidatedRequest;

export const servicesRouter = Router();

async function findOperatorProfileId(userId: string): Promise<string | null> {
  const profile = await prisma.operatorProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  return profile?.id ?? null;
}

servicesRouter.use(requireAuth);

servicesRouter.post(
  '/',
  requireRole(UserRole.CLIENT),
  validate(createServiceSchema, 'body'),
  async (req, res, next) => {
    try {
      const sr = req as ServiceRequest;
      const user = sr.user!;
      const data = sr.validated!['body'] as {
        type: ServiceType;
        originLat: number;
        originLng: number;
        destLat?: number;
        destLng?: number;
        description?: string;
        photoUrl?: string;
      };

      const service = await prisma.$transaction(async (tx) => {
        await lockActiveAccount(tx, user.id);
        const clientProfile = await tx.clientProfile.upsert({
          where: { userId: user.id },
          update: {},
          create: { userId: user.id },
        });

        const expiresAt = new Date(
          Date.now() + env.SERVICE_TIMEOUT_MINUTES * 60 * 1000,
        );

        return tx.service.create({
          data: {
            clientProfileId: clientProfile.id,
            type: data.type,
            originLat: data.originLat,
            originLng: data.originLng,
            destLat: data.destLat ?? null,
            destLng: data.destLng ?? null,
            description: data.description ?? null,
            photoUrl: data.photoUrl ?? null,
            status: ServiceStatus.PENDING,
            expiresAt,
          },
        });
      });

      res.status(201).json({
        id: service.id,
        status: service.status,
        expiresAt: service.expiresAt,
        type: service.type,
        originLat: service.originLat,
        originLng: service.originLng,
      });
    } catch (err) {
      next(err);
    }
  },
);

servicesRouter.get(
  '/',
  requireRole(UserRole.CLIENT),
  validate(listServicesQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const sr = req as ServiceRequest;
      const { limit, cursor } = sr.validated!['query'] as {
        limit: number;
        cursor?: string;
      };
      const position = cursor ? decodeListCursor(cursor) : null;
      if (cursor && !position) {
        return res
          .status(400)
          .json({ error: 'Validation failed', code: 'VALIDATION_ERROR' });
      }
      const profile = await prisma.clientProfile.findUnique({
        where: { userId: sr.user!.id },
        select: { id: true },
      });
      if (!profile) return res.json({ items: [], nextCursor: null });

      const rows = await prisma.service.findMany({
        where: {
          clientProfileId: profile.id,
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
          destLat: true,
          destLng: true,
          description: true,
          photoUrl: true,
          expiresAt: true,
          createdAt: true,
        },
      });
      const hasMore = rows.length > limit;
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      return res.json({
        items: page.map((row) => ({
          ...row,
          expiresAt: row.expiresAt.toISOString(),
          createdAt: row.createdAt.toISOString(),
        })),
        nextCursor: hasMore && last ? encodeListCursor(last) : null,
      });
    } catch (err) {
      next(err);
    }
  },
);

servicesRouter.get(
  '/nearby',
  requireRole(UserRole.OPERATOR),
  validate(nearbyServicesQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const sr = req as ServiceRequest;
      const { lat, lng, radiusKm } = sr.validated!['query'] as {
        lat: number;
        lng: number;
        radiusKm?: number;
      };
      const radiusMeters =
        (radiusKm ?? Math.min(env.NEARBY_RADIUS_KM, NEARBY_MAX_RADIUS_KM)) *
        1000;

      const operatorProfileId = await findOperatorProfileId(sr.user!.id);

      const services = await prisma.$queryRaw<
        Array<{
          id: string;
          type: string;
          status: string;
          originLat: number;
          originLng: number;
          destLat: number | null;
          destLng: number | null;
          description: string | null;
          photoUrl: string | null;
          expiresAt: Date;
          createdAt: Date;
          updatedAt: Date;
          quoteCount: number;
        }>
      >`
        SELECT
          s.id, s.type, s.status, s."originLat", s."originLng",
          s."destLat", s."destLng", s.description, s."photoUrl",
          s."expiresAt", s."createdAt", s."updatedAt",
          (SELECT COUNT(*)::int FROM "Quote" q WHERE q."serviceId" = s.id)
            AS "quoteCount"
        FROM "Service" s
        WHERE
          ST_DWithin(
            ST_MakePoint(s."originLng", s."originLat")::geography,
            ST_MakePoint(${lng}::float8, ${lat}::float8)::geography,
            ${radiusMeters}::float8
          )
          AND s.status IN ('PENDING'::"ServiceStatus", 'QUOTED'::"ServiceStatus")
          AND s."expiresAt" > NOW()
          AND NOT EXISTS (
            SELECT 1 FROM "Quote" mine
            WHERE mine."serviceId" = s.id
              AND mine."operatorProfileId" = ${operatorProfileId}::text
          )
        ORDER BY s."createdAt" DESC
        LIMIT ${NEARBY_MAX_RESULTS}
      `;

      res.json(
        services.map((s) => ({
          ...toOperatorPreview(s),
          quoteCount: s.quoteCount,
        })),
      );
    } catch (err) {
      next(err);
    }
  },
);

servicesRouter.get('/:id', async (req, res, next) => {
  try {
    const user = (req as AuthedRequest).user!;
    const serviceId = req.params.id as string;

    const service = await prisma.service.findUnique({
      where: { id: serviceId },
      include: {
        client: true,
        payment: {
          select: {
            id: true,
            status: true,
            amount: true,
            commission: true,
            operatorAmount: true,
          },
        },
      },
    });

    if (!service) {
      return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
    }

    const isOwner = service.client.userId === user.id;
    const isAdmin = user.role === UserRole.ADMIN;

    if (isOwner || isAdmin) {
      return res.json(service);
    }

    if (user.role === UserRole.OPERATOR) {
      const operatorProfileId = await findOperatorProfileId(user.id);
      if (
        operatorProfileId !== null &&
        service.assignedOperatorProfileId === operatorProfileId
      ) {
        const {
          client: _client,
          clientProfileId: _cpid,
          ...assignedData
        } = service;
        return res.json(assignedData);
      }
      if (isOpenForQuotes(service)) {
        return res.json(toOperatorPreview(service));
      }
    }

    return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
  } catch (err) {
    next(err);
  }
});

servicesRouter.patch(
  '/:id/status',
  validate(updateServiceStatusSchema, 'body'),
  async (req, res, next) => {
    try {
      const sr = req as ServiceRequest;
      const user = sr.user!;
      const serviceId = req.params.id as string;
      const { status: targetStatus } = sr.validated!['body'] as {
        status: ServiceStatusEnum;
      };

      const service = await prisma.service.findUnique({
        where: { id: serviceId },
        include: { client: true },
      });

      if (!service) {
        return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
      }

      const fromStatus = service.status as ServiceStatusEnum;
      const isOwner = service.client.userId === user.id;

      const isActiveCancel =
        fromStatus === ServiceStatus.ACTIVE &&
        targetStatus === ServiceStatus.CANCELLED;
      const activeCancelEnabled =
        isActiveCancel && (await isFeatureEnabled('reintentoPago', user));

      if (user.role === UserRole.CLIENT) {
        if (!isOwner) {
          return res
            .status(activeCancelEnabled ? 404 : 403)
            .json(
              activeCancelEnabled
                ? { error: 'Not Found', code: 'NOT_FOUND' }
                : { error: 'Forbidden', code: 'FORBIDDEN' },
            );
        }
      } else if (user.role === UserRole.OPERATOR) {
        const operatorProfileId = await findOperatorProfileId(user.id);
        if (
          operatorProfileId === null ||
          service.assignedOperatorProfileId !== operatorProfileId
        ) {
          return res
            .status(404)
            .json({ error: 'Not Found', code: 'NOT_FOUND' });
        }
        if (targetStatus !== ServiceStatus.COMPLETED && !activeCancelEnabled) {
          return res
            .status(403)
            .json({ error: 'Forbidden', code: 'FORBIDDEN' });
        }
      } else {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });
      }

      assertTransition(fromStatus, targetStatus, user.role);
      if (isActiveCancel && !activeCancelEnabled) {
        throw new ConflictError(
          `Illegal transition: ${fromStatus} → ${targetStatus}`,
        );
      }

      if (isActiveCancel) {
        const payment = await prisma.payment.findUnique({
          where: { serviceId },
        });
        if (payment?.status === 'CONFIRMED') {
          throw new ConflictError(
            'Cannot cancel a service with a confirmed payment',
          );
        }
        await prisma.$transaction(async (tx) => {
          await tx.payment.updateMany({
            where: { serviceId, status: 'PENDING' },
            data: { status: 'FAILED' },
          });
          const { count } = await tx.service.updateMany({
            where: {
              id: serviceId,
              status: ServiceStatus.ACTIVE,
              payment: { isNot: { status: 'CONFIRMED' } },
            },
            data: { status: ServiceStatus.CANCELLED },
          });
          if (count !== 1) {
            throw new ConflictError('Service changed, try again');
          }
        });
        return res.json(
          await prisma.service.findUniqueOrThrow({ where: { id: serviceId } }),
        );
      }

      if (
        fromStatus === ServiceStatus.ACTIVE &&
        targetStatus === ServiceStatus.COMPLETED
      ) {
        const payment = await prisma.payment.findUnique({
          where: { serviceId },
        });
        if (!payment || payment.status !== 'CONFIRMED') {
          throw new PaymentPendingError();
        }
      }

      const isCompletion = targetStatus === ServiceStatus.COMPLETED;
      const { count } = await prisma.service.updateMany({
        where: {
          id: serviceId,
          status: fromStatus,
          ...(isCompletion
            ? { payment: { is: { status: 'CONFIRMED' as const } } }
            : {}),
        },
        data: { status: targetStatus },
      });
      if (count !== 1) {
        throw new ConflictError('Service changed, try again');
      }

      res.json(
        await prisma.service.findUniqueOrThrow({ where: { id: serviceId } }),
      );
    } catch (err) {
      next(err);
    }
  },
);
