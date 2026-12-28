import { Router } from 'express';
import {
  ServiceStatus,
  ServiceType,
  UserRole,
  VehicleType,
} from '@destrabe/shared';
import type { ServiceStatus as ServiceStatusEnum } from '@destrabe/shared';
import { requireAuth, requireRole, AuthedRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import type { ValidatedRequest } from '../middleware/validate';
import {
  cancelServiceSchema,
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
import {
  assertTransition,
  ConflictError,
  moveService,
} from '../services/serviceMachine';
import { PaymentPendingError } from '../services/paymentGateway';
import { lockActiveAccount } from '../services/accountDeletion';
import { shownOriginWithin } from '../services/nearbyFilter';
import {
  isOpenForQuotes,
  roundCoord,
  toClientOperatorView,
  seesClientData,
  toClientRefund,
  toOperatorCancelledView,
  toOperatorPreview,
} from '../services/serviceAccess';
import {
  closeOpenAttempts,
  PAYMENT_CURRENCY,
} from '../services/paymentAttempts';
import { serviceRefundCases } from '../services/refundCases';
import { releaseUnpaidService } from '../services/serviceRelease';
import {
  cancelPaidService,
  previewCancellation,
  toCancellationView,
} from '../services/paidCancellation';
import {
  previewNoShow,
  readOperatorReport,
  reportNoShow,
  toNoShowView,
} from '../services/noShowReport';
import { notifyClient } from '../lib/notifications';
import { photoStorageOf } from './photos.routes';
import {
  ALL_VEHICLE_TYPES,
  findOperatorViewer,
} from '../services/operatorVehicles';
import { measureRoute } from '../services/routeDistance';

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
        destLat: number;
        destLng: number;
        originReference?: string;
        destReference?: string;
        description?: string;
        vehicleType: VehicleType;
        vehicleDescription: string;
      };

      const distance = await measureRoute(
        { lat: roundCoord(data.originLat), lng: roundCoord(data.originLng) },
        { lat: roundCoord(data.destLat), lng: roundCoord(data.destLng) },
      );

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
            destLat: data.destLat,
            destLng: data.destLng,
            originReference: data.originReference ?? null,
            destReference: data.destReference ?? null,
            description: data.description ?? null,
            vehicleType: data.vehicleType,
            vehicleDescription: data.vehicleDescription,
            distanceMeters: distance.meters,
            distanceKind: distance.kind,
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
        vehicleType: service.vehicleType,
        vehicleDescription: service.vehicleDescription,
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
          vehicleType: true,
          vehicleDescription: true,
          expiresAt: true,
          createdAt: true,
          payment: { select: { dueAt: true } },
        },
      });
      const hasMore = rows.length > limit;
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      return res.json({
        items: page.map(({ payment, ...row }) => ({
          ...row,
          expiresAt: row.expiresAt.toISOString(),
          createdAt: row.createdAt.toISOString(),
          paymentDueAt:
            row.status === ServiceStatus.AWAITING_PAYMENT
              ? (payment?.dueAt?.toISOString() ?? null)
              : null,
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

      const profile = await prisma.operatorProfile.findUnique({
        where: { userId: sr.user!.id },
        select: { id: true, vehicleTypes: true },
      });
      const operatorProfileId = profile?.id ?? null;
      const carried: string[] = profile?.vehicleTypes ?? ALL_VEHICLE_TYPES;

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
          vehicleType: string | null;
          vehicleDescription: string | null;
          distanceMeters: number | null;
          distanceKind: 'ROAD' | 'STRAIGHT_LINE' | null;
          expiresAt: Date;
          createdAt: Date;
          updatedAt: Date;
          quoteCount: number;
          photos: { id: string }[];
        }>
      >`
        SELECT
          s.id, s.type, s.status, s."originLat", s."originLng",
          s."destLat", s."destLng", s.description,
          s."vehicleType", s."vehicleDescription",
          s."distanceMeters", s."distanceKind",
          s."expiresAt", s."createdAt", s."updatedAt",
          (SELECT COUNT(*)::int FROM "Quote" q WHERE q."serviceId" = s.id)
            AS "quoteCount",
          COALESCE(
            (SELECT json_agg(json_build_object('id', p.id) ORDER BY p."createdAt", p.id)
             FROM "ServicePhoto" p WHERE p."serviceId" = s.id),
            '[]'::json
          ) AS photos
        FROM "Service" s
        WHERE
          ${shownOriginWithin({ lat, lng }, radiusMeters)}
          AND s.status IN ('PENDING'::"ServiceStatus", 'QUOTED'::"ServiceStatus")
          AND s."expiresAt" > NOW()
          AND (
            s."vehicleType" IS NULL
            OR s."vehicleType"::text = ANY(${carried}::text[])
          )
          AND NOT EXISTS (
            SELECT 1 FROM "Quote" mine
            WHERE mine."serviceId" = s.id
              AND mine."operatorProfileId" = ${operatorProfileId}::text
          )
        ORDER BY s."createdAt" DESC
        LIMIT ${NEARBY_MAX_RESULTS}
      `;

      const showPhotos = photoStorageOf(req) !== null;
      res.json(
        services.map((s) => ({
          ...toOperatorPreview(s, showPhotos ? s.photos : []),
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
      omit: { photoUrl: true },
      include: {
        client: true,
        assignedOperator: {
          select: {
            id: true,
            photoKey: true,
            truckType: true,
            licensePlate: true,
            user: { select: { name: true, phoneNumber: true } },
          },
        },
        payment: {
          select: {
            id: true,
            status: true,
            amount: true,
            commission: true,
            operatorAmount: true,
            dueAt: true,
          },
        },
        noShowReport: { select: { createdAt: true } },
        photos: {
          select: { id: true },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        },
      },
    });

    if (!service) {
      return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
    }
    const photos = photoStorageOf(req) ? service.photos : [];

    const isOwner = service.client.userId === user.id;
    const isAdmin = user.role === UserRole.ADMIN;

    if (isOwner || isAdmin) {
      const { assignedOperator, ...rest } = service;
      const refundable = await prisma.paymentAttempt.findMany({
        where: {
          payment: { serviceId },
          status: 'REFUND_PENDING',
          NOT: { refundCase: { is: { status: 'DONE' } } },
          receivedCurrency: PAYMENT_CURRENCY,
        },
        select: { receivedAmount: true, updatedAt: true },
      });
      return res.json({
        ...rest,
        photos,
        operator: toClientOperatorView(
          assignedOperator,
          service.payment,
          photoStorageOf(req) !== null,
        ),
        refund: toClientRefund(refundable, service.payment?.dueAt),
        refundCases: await serviceRefundCases(serviceId),
      });
    }

    if (user.role === UserRole.OPERATOR) {
      const viewer = await findOperatorViewer(user.id, service);
      if (viewer !== null && service.assignedOperatorProfileId === viewer.id) {
        if (service.status === ServiceStatus.CANCELLED) {
          return res.json({
            ...toOperatorCancelledView(service),
            payment: service.payment,
            noShowReport: await readOperatorReport(serviceId),
          });
        }
        if (!seesClientData(service)) {
          return res.json({
            ...toOperatorPreview(service, photos),
            payment: service.payment,
          });
        }
        const {
          client: _client,
          clientProfileId: _cpid,
          assignedOperator: _operator,
          ...assignedData
        } = service;
        return res.json({ ...assignedData, photos });
      }
      if ((viewer?.receives ?? true) && isOpenForQuotes(service)) {
        return res.json(toOperatorPreview(service, photos));
      }
    }

    return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
  } catch (err) {
    next(err);
  }
});

servicesRouter.get('/:id/cancellation', async (req, res, next) => {
  try {
    const decision = await previewCancellation(
      req.params.id as string,
      (req as AuthedRequest).user!,
    );
    if (!decision) {
      return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
    }
    res.json(toCancellationView(decision));
  } catch (err) {
    next(err);
  }
});

servicesRouter.post(
  '/:id/cancel',
  validate(cancelServiceSchema, 'body'),
  async (req, res, next) => {
    try {
      const sr = req as ServiceRequest;
      const { expectedRefund } = sr.validated!['body'] as {
        expectedRefund: 'FULL' | 'NONE';
      };
      const cancelled = await cancelPaidService(
        req.params.id as string,
        sr.user!,
        expectedRefund,
      );
      if (!cancelled) {
        return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
      }
      const { service, refundCase } = cancelled;
      res.json({
        ...(sr.user!.role === UserRole.OPERATOR
          ? toOperatorCancelledView(service)
          : service),
        refundCase,
      });
    } catch (err) {
      next(err);
    }
  },
);

servicesRouter.get('/:id/no-show', async (req, res, next) => {
  try {
    const reportableFrom = await previewNoShow(
      req.params.id as string,
      (req as AuthedRequest).user!,
    );
    if (!reportableFrom) {
      return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
    }
    res.json(toNoShowView(reportableFrom));
  } catch (err) {
    next(err);
  }
});

servicesRouter.post('/:id/no-show', async (req, res, next) => {
  try {
    const reported = await reportNoShow(
      req.params.id as string,
      (req as AuthedRequest).user!,
    );
    if (!reported) {
      return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
    }
    const { service, refundCase, noShowReport } = reported;
    res.json({
      ...service,
      refundCase,
      noShowReport: { createdAt: noShowReport.createdAt },
    });
  } catch (err) {
    next(err);
  }
});

servicesRouter.post(
  '/:id/withdraw',
  requireRole(UserRole.OPERATOR),
  async (req, res, next) => {
    try {
      const serviceId = req.params.id as string;
      const operatorProfileId = await findOperatorProfileId(
        (req as AuthedRequest).user!.id,
      );
      const service = await prisma.service.findUnique({
        where: { id: serviceId },
        select: { status: true, assignedOperatorProfileId: true },
      });
      if (
        !service ||
        operatorProfileId === null ||
        service.assignedOperatorProfileId !== operatorProfileId
      ) {
        return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
      }

      const released = await releaseUnpaidService(serviceId, {
        actor: 'OPERATOR',
        operatorProfileId,
      });
      if (!released) {
        throw new ConflictError('Service is not awaiting payment');
      }
      notifyClient(released, 'operator_withdrew');
      res.json({ id: released.id, status: released.status });
    } catch (err) {
      next(err);
    }
  },
);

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

      if (user.role === UserRole.CLIENT) {
        if (!isOwner) {
          return fromStatus === ServiceStatus.AWAITING_PAYMENT
            ? res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' })
            : res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });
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
        if (targetStatus !== ServiceStatus.COMPLETED) {
          return res
            .status(403)
            .json({ error: 'Forbidden', code: 'FORBIDDEN' });
        }
      } else {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });
      }

      if (
        fromStatus === ServiceStatus.ACTIVE &&
        targetStatus === ServiceStatus.CANCELLED
      ) {
        throw new ConflictError(
          'Paid services are cancelled with POST /services/:id/cancel',
          'CANCEL_CONFIRMATION_REQUIRED',
        );
      }

      assertTransition(fromStatus, targetStatus, user.role);

      if (fromStatus === ServiceStatus.AWAITING_PAYMENT) {
        await prisma.$transaction(async (tx) => {
          await tx.payment.updateMany({
            where: { serviceId, status: { in: ['PENDING', 'FAILED'] } },
            data: { status: 'FAILED' },
          });
          await closeOpenAttempts(tx, serviceId);
          const cancelled = await moveService(tx, {
            id: serviceId,
            from: fromStatus,
            to: targetStatus,
            actor: user.role,
          });
          if (!cancelled) {
            throw new ConflictError('Service changed, try again');
          }
        });
        return res.json(
          await prisma.service.findUniqueOrThrow({
            where: { id: serviceId },
            omit: { photoUrl: true },
          }),
        );
      }

      const isCompletion = targetStatus === ServiceStatus.COMPLETED;
      if (isCompletion) {
        const payment = await prisma.payment.findUnique({
          where: { serviceId },
        });
        if (!payment || payment.status !== 'CONFIRMED') {
          throw new PaymentPendingError();
        }
      }

      const moved = await moveService(prisma, {
        id: serviceId,
        from: fromStatus,
        to: targetStatus,
        actor: user.role,
        where: isCompletion
          ? { payment: { is: { status: 'CONFIRMED' as const } } }
          : undefined,
      });
      if (!moved) {
        throw new ConflictError('Service changed, try again');
      }

      res.json(
        await prisma.service.findUniqueOrThrow({
          where: { id: serviceId },
          omit: { photoUrl: true },
        }),
      );
    } catch (err) {
      next(err);
    }
  },
);
