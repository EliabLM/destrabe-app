import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { ServiceStatus, UserRole } from '@destrabe/shared';
import type {
  AcceptQuoteInput,
  CreateQuoteInput,
  QuoteEstimate,
  QuoteEstimateQuery,
} from '@destrabe/shared';
import { requireAuth, requireRole, AuthedRequest } from '../middleware/auth';
import { validate } from '../middleware/validate';
import type { ValidatedRequest } from '../middleware/validate';
import {
  createQuoteSchema,
  acceptQuoteSchema,
  quoteEstimateQuerySchema,
} from '@destrabe/shared';
import { prisma } from '../lib/prisma';
import { assertTransition, ConflictError } from '../services/serviceMachine';
import { notifyClient } from '../lib/notifications';
import { env } from '../lib/env';
import { calculateCommission } from '../services/commission';

type ServiceRequest = AuthedRequest & ValidatedRequest;

export class AlreadyAcceptedError extends Error {
  status = 409;
  code = 'ALREADY_ACCEPTED' as const;

  constructor(message = 'Service already accepted a quote') {
    super(message);
    this.name = 'AlreadyAcceptedError';
  }
}

export class ServiceExpiredError extends Error {
  status = 409;
  code = 'SERVICE_EXPIRED' as const;

  constructor(message = 'Service expired') {
    super(message);
    this.name = 'ServiceExpiredError';
  }
}

export class QuoteChangedError extends Error {
  status = 409;
  code = 'QUOTE_CHANGED' as const;

  constructor(public amount: number) {
    super('Quote amount changed');
    this.name = 'QuoteChangedError';
  }
}

export const serviceQuotesRouter = Router();

serviceQuotesRouter.use(requireAuth);

serviceQuotesRouter.post(
  '/:id/quotes',
  requireRole(UserRole.OPERATOR),
  validate(createQuoteSchema, 'body'),
  async (req, res, next) => {
    try {
      const sr = req as ServiceRequest;
      const user = sr.user!;
      const serviceId = req.params.id as string;
      const data = sr.validated!['body'] as CreateQuoteInput;

      const service = await prisma.service.findUnique({
        where: { id: serviceId },
        include: { client: true },
      });
      if (!service) {
        return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
      }

      if (
        service.status !== ServiceStatus.PENDING &&
        service.status !== ServiceStatus.QUOTED
      ) {
        return res.status(409).json({
          error: 'Service not accepting quotes',
          code: 'INVALID_TRANSITION',
        });
      }

      const operatorProfile = await prisma.operatorProfile.findUnique({
        where: { userId: user.id },
      });
      if (!operatorProfile) {
        return res.status(422).json({
          error: 'Operator profile required to quote',
          code: 'OPERATOR_PROFILE_REQUIRED',
        });
      }

      if (!operatorProfile.available) {
        return res.status(409).json({
          error: 'Operator must be available to quote',
          code: 'OPERATOR_NOT_AVAILABLE',
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const [locked] = await tx.$queryRaw<
          { status: ServiceStatus; expired: boolean }[]
        >`
          SELECT status, "expiresAt" <= NOW() AS expired
          FROM "Service" WHERE id = ${serviceId} FOR UPDATE`;
        if (
          !locked ||
          (locked.status !== ServiceStatus.PENDING &&
            locked.status !== ServiceStatus.QUOTED)
        ) {
          return null;
        }
        if (locked.expired) throw new ServiceExpiredError();

        const key = {
          serviceId_operatorProfileId: {
            serviceId,
            operatorProfileId: operatorProfile.id,
          },
        };
        const fields = {
          amount: data.amount,
          estimatedMinutes: data.estimatedMinutes ?? null,
          note: data.note ?? null,
        };
        const existing = await tx.quote.findUnique({
          where: key,
          select: { id: true },
        });
        const q = existing
          ? await tx.quote.update({
              where: key,
              data: { ...fields, createdAt: new Date() },
            })
          : await tx.quote.create({
              data: {
                serviceId,
                operatorProfileId: operatorProfile.id,
                ...fields,
              },
            });

        if (locked.status === ServiceStatus.PENDING) {
          assertTransition(
            ServiceStatus.PENDING,
            ServiceStatus.QUOTED,
            'system',
          );
          await tx.service.update({
            where: { id: serviceId },
            data: { status: ServiceStatus.QUOTED },
          });
        }
        return { quote: q, replaced: existing !== null };
      });

      if (!result) {
        return res.status(409).json({
          error: 'Service not accepting quotes',
          code: 'INVALID_TRANSITION',
        });
      }
      const { quote, replaced } = result;

      notifyClient(service, 'quote_received');

      res.status(replaced ? 200 : 201).json({
        id: quote.id,
        amount: quote.amount,
        estimatedMinutes: quote.estimatedMinutes,
        note: quote.note,
      });
    } catch (err) {
      next(err);
    }
  },
);

serviceQuotesRouter.get('/:id/quotes', async (req, res, next) => {
  try {
    const sr = req as ServiceRequest;
    const user = sr.user!;
    const serviceId = req.params.id as string;

    const service = await prisma.service.findUnique({
      where: { id: serviceId },
      include: { client: true },
    });
    if (!service) {
      return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
    }

    const isOwner = service.client.userId === user.id;
    const isAdmin = user.role === UserRole.ADMIN;

    if (isOwner || isAdmin) {
      const quotes = await prisma.quote.findMany({
        where: { serviceId },
        include: {
          operator: {
            select: { truckType: true, licensePlate: true, rating: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      return res.json(quotes);
    }

    if (user.role === UserRole.OPERATOR) {
      const operatorProfile = await prisma.operatorProfile.findUnique({
        where: { userId: user.id },
      });
      if (!operatorProfile) return res.json([]);
      const quotes = await prisma.quote.findMany({
        where: { serviceId, operatorProfileId: operatorProfile.id },
        orderBy: { createdAt: 'desc' },
      });
      return res.json(quotes);
    }

    return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
  } catch (err) {
    next(err);
  }
});

export const quotesAcceptRouter = Router();

quotesAcceptRouter.use(requireAuth);

quotesAcceptRouter.get(
  '/estimate',
  requireRole(UserRole.OPERATOR),
  validate(quoteEstimateQuerySchema, 'query'),
  (req, res) => {
    const { amount } = (req as ServiceRequest).validated![
      'query'
    ] as QuoteEstimateQuery;
    const estimate: QuoteEstimate = {
      amount,
      ...calculateCommission(amount, env.PAYMENT_COMMISSION_RATE),
    };
    res.json(estimate);
  },
);

quotesAcceptRouter.post(
  '/:id/accept',
  requireRole(UserRole.CLIENT),
  validate(acceptQuoteSchema, 'body'),
  async (req, res, next) => {
    try {
      const sr = req as ServiceRequest;
      const user = sr.user!;
      const quoteId = req.params.id as string;
      const { expectedAmount } = sr.validated!['body'] as AcceptQuoteInput;

      const quote = await prisma.quote.findUnique({
        where: { id: quoteId },
        include: { service: { include: { client: true } } },
      });
      if (!quote) {
        return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
      }

      const service = quote.service;
      const isOwner = service.client.userId === user.id;
      if (!isOwner) {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });
      }

      if (service.status === ServiceStatus.ACTIVE) {
        throw new AlreadyAcceptedError();
      }

      assertTransition(
        service.status as ServiceStatus,
        ServiceStatus.ACTIVE,
        'CLIENT',
      );

      try {
        const updated = await prisma.$transaction(async (tx) => {
          const { count } = await tx.service.updateMany({
            where: {
              id: service.id,
              status: ServiceStatus.QUOTED,
              expiresAt: { gt: new Date() },
            },
            data: {
              status: ServiceStatus.ACTIVE,
              acceptedQuoteId: quote.id,
              assignedOperatorProfileId: quote.operatorProfileId,
            },
          });
          if (count !== 1) {
            const now = await tx.service.findUniqueOrThrow({
              where: { id: service.id },
              select: { status: true },
            });
            if (now.status === ServiceStatus.ACTIVE) {
              throw new AlreadyAcceptedError();
            }
            if (now.status === ServiceStatus.QUOTED) {
              throw new ServiceExpiredError();
            }
            throw new ConflictError(
              `Cannot accept a quote on a ${now.status} service`,
            );
          }
          const current = await tx.quote.findUniqueOrThrow({
            where: { id: quote.id },
            select: { amount: true },
          });
          if (current.amount !== expectedAmount) {
            throw new QuoteChangedError(current.amount);
          }
          const { commission, operatorAmount } = calculateCommission(
            current.amount,
            env.PAYMENT_COMMISSION_RATE,
          );
          await tx.payment.create({
            data: {
              serviceId: service.id,
              amount: current.amount,
              commission,
              operatorAmount,
              status: 'PENDING',
              mpPaymentId: null,
            },
          });
          return tx.service.findUniqueOrThrow({ where: { id: service.id } });
        });
        res.json(updated);
      } catch (err) {
        if (err instanceof QuoteChangedError) {
          return res.status(409).json({
            error: err.message,
            code: err.code,
            amount: err.amount,
          });
        }
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          throw new AlreadyAcceptedError();
        }
        throw err;
      }
    } catch (err) {
      next(err);
    }
  },
);
