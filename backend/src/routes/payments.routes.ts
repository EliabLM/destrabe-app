import { Router, type RequestHandler } from 'express';
import {
  UserRole,
  simulatePaymentSchema,
  type SimulatePaymentInput,
} from '@destrabe/shared';
import { requireAuth, requireRole, AuthedRequest } from '../middleware/auth';
import { requireFeature } from '../middleware/requireFeature';
import { validate, type ValidatedRequest } from '../middleware/validate';
import { env } from '../lib/env';
import { prisma } from '../lib/prisma';
import { getPaymentGateway } from '../services/paymentFactory';
import {
  reopenFailedPayment,
  settlePendingPayment,
} from '../services/paymentSettlement';
import {
  AlreadyProcessedError,
  PaymentPendingError,
  MercadoPagoError,
  type WebhookHeaders,
} from '../services/paymentGateway';

type PaymentRequest = AuthedRequest & ValidatedRequest;

export const paymentsRouter = Router();

paymentsRouter.post(
  '/:id/init',
  requireAuth,
  requireRole(UserRole.CLIENT),
  async (req, res, next) => {
    try {
      const sr = req as PaymentRequest;
      const user = sr.user!;
      const paymentId = req.params.id as string;

      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: { service: { include: { client: true } } },
      });
      if (!payment) {
        return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
      }

      const isOwner = payment.service.client.userId === user.id;
      if (!isOwner) {
        return res.status(403).json({ error: 'Forbidden', code: 'FORBIDDEN' });
      }

      if (payment.status !== 'PENDING') {
        throw new AlreadyProcessedError('Payment already processed');
      }

      const gateway = getPaymentGateway();
      const gatewayResult = await gateway.initPayment({
        id: payment.id,
        amount: payment.amount,
        commission: payment.commission,
        operatorAmount: payment.operatorAmount,
      });

      const updated = await prisma.payment.update({
        where: { id: payment.id },
        data: { mpPaymentId: gatewayResult.gatewayPaymentId },
      });

      res.json({
        gatewayPaymentId: updated.mpPaymentId,
        redirectUrl: gatewayResult.redirectUrl,
        ...(gatewayResult.simulated ? { simulated: true } : {}),
      });
    } catch (err) {
      next(err);
    }
  },
);

paymentsRouter.post(
  '/:id/retry',
  requireAuth,
  requireFeature('reintentoPago'),
  async (req, res, next) => {
    try {
      const payment = await prisma.payment.findUnique({
        where: { id: req.params.id as string },
        include: { service: { include: { client: true } } },
      });
      if (
        !payment ||
        payment.service.client.userId !== (req as AuthedRequest).user!.id
      ) {
        return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
      }

      if (
        payment.status !== 'FAILED' ||
        !(await reopenFailedPayment(payment.id))
      ) {
        throw new AlreadyProcessedError();
      }

      res.json({ id: payment.id, status: 'PENDING' });
    } catch (err) {
      next(err);
    }
  },
);

paymentsRouter.post('/webhook', async (req, res, next) => {
  try {
    const gateway = getPaymentGateway();
    const result = await gateway.processWebhook(
      req.body,
      req.headers as WebhookHeaders,
    );

    if (!result.paymentId) {
      return res
        .status(400)
        .json({ error: 'Validation error', code: 'VALIDATION_ERROR' });
    }

    const payment = await prisma.payment.findUnique({
      where: { id: result.paymentId },
    });
    if (!payment) {
      return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
    }

    if (payment.status !== 'PENDING') {
      return res.json({ status: payment.status });
    }

    if (result.status === 'ignored') {
      return res.json({ status: 'ignored' });
    }

    const settled = await settlePendingPayment(
      payment.id,
      result.status,
      result.gatewayReference,
    );
    if (!settled) {
      const current = await prisma.payment.findUniqueOrThrow({
        where: { id: payment.id },
        select: { status: true },
      });
      return res.json({ status: current.status });
    }

    res.json({ status: result.status });
  } catch (err) {
    const e = err as Error & { status?: number; code?: string };
    if (
      e instanceof AlreadyProcessedError ||
      e instanceof PaymentPendingError
    ) {
      return res.status(409).json({ error: e.message, code: e.code });
    }
    if (e instanceof MercadoPagoError) {
      return res.status(502).json({ error: e.message, code: e.code });
    }
    if (e.status === 401 || e.code === 'UNAUTHORIZED') {
      return res.status(401).json({ error: e.message, code: 'UNAUTHORIZED' });
    }
    if (e.status === 404 || e.code === 'NOT_FOUND') {
      return res.status(404).json({ error: e.message, code: 'NOT_FOUND' });
    }
    if (e.status === 400 || e.code === 'VALIDATION_ERROR') {
      return res
        .status(400)
        .json({ error: e.message, code: 'VALIDATION_ERROR' });
    }
    next(err);
  }
});

const requireStubGateway: RequestHandler = (_req, res, next) => {
  if (env.PAYMENT_GATEWAY !== 'stub') {
    return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
  }
  next();
};

const SIMULATED_STATUS = {
  approved: 'CONFIRMED',
  rejected: 'FAILED',
} as const;

paymentsRouter.post(
  '/:id/simulate',
  requireAuth,
  requireStubGateway,
  requireFeature('pagoSimulado'),
  validate(simulatePaymentSchema, 'body'),
  async (req, res, next) => {
    try {
      const sr = req as PaymentRequest;
      const paymentId = req.params.id as string;
      const { result } = sr.validated!['body'] as SimulatePaymentInput;

      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: { service: { include: { client: true } } },
      });
      if (!payment || payment.service.client.userId !== sr.user!.id) {
        return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
      }

      if (payment.status !== 'PENDING') {
        throw new AlreadyProcessedError();
      }

      const status = SIMULATED_STATUS[result];
      if (!(await settlePendingPayment(payment.id, status))) {
        throw new AlreadyProcessedError();
      }

      res.json({ id: payment.id, status });
    } catch (err) {
      next(err);
    }
  },
);
