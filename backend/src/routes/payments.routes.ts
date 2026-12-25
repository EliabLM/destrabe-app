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
  openPaymentAttempt,
  reopenFailedPayment,
  settleNotice,
  settleSimulatedPayment,
} from '../services/paymentSettlement';
import {
  AlreadyProcessedError,
  type WebhookHeaders,
} from '../services/paymentGateway';
import {
  RETURN_CHECK_INTERVAL_MS,
  checkAttempt,
  logCheckFailure,
} from '../services/paymentCheck';

type PaymentRequest = AuthedRequest & ValidatedRequest;

function asUnauthorized(err: unknown) {
  if ((err as { status?: unknown }).status !== 401) return err;
  return Object.assign(err as Error, { code: 'UNAUTHORIZED' });
}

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

      const { attempt, dueAt } = await openPaymentAttempt(payment.id);
      const { reference, amount, currency } = attempt;
      const gateway = getPaymentGateway();
      const gatewayResult = await gateway.initPayment({
        reference,
        amount,
        currency,
        expiresAt: dueAt,
      });

      res.json({
        gatewayPaymentId: gatewayResult.gatewayPaymentId,
        redirectUrl: gatewayResult.redirectUrl,
        reference,
        amount,
        ...(gatewayResult.simulated ? { simulated: true } : {}),
      });
    } catch (err) {
      next(err);
    }
  },
);

paymentsRouter.post('/:id/retry', requireAuth, async (req, res, next) => {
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
});

paymentsRouter.post('/webhook', async (req, res, next) => {
  try {
    const gateway = getPaymentGateway();
    const result = await gateway.processWebhook(
      req.body,
      req.headers as WebhookHeaders,
    );

    if (result.status === 'ignored') {
      return res.json({ status: 'ignored' });
    }

    const status = await settleNotice(result);
    if (!status) {
      return res.status(404).json({ error: 'Not Found', code: 'NOT_FOUND' });
    }

    res.json({ status });
  } catch (err) {
    next(asUnauthorized(err));
  }
});

const RETURN_PAGE = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Destrabe</title>
</head>
<body>
<h1>Ya puede volver a Destrabe</h1>
<p>Cierre esta ventana. El estado del pago aparece en la app.</p>
</body>
</html>
`;

const TRANSACTION_ID = /^[A-Za-z0-9-]{1,64}$/;

paymentsRouter.get('/return/:reference', async (req, res) => {
  const reference = req.params.reference as string;
  const id = req.query.id;
  const transactionId =
    typeof id === 'string' && TRANSACTION_ID.test(id) ? id : undefined;
  const malformed = id !== undefined && !transactionId;
  if (env.PAYMENT_GATEWAY === 'wompi' && !malformed) {
    try {
      await checkAttempt(reference, {
        transactionId,
        minIntervalMs: RETURN_CHECK_INTERVAL_MS,
      });
    } catch (err) {
      logCheckFailure(reference, err);
    }
  }
  res.type('html').send(RETURN_PAGE);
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

      const status = SIMULATED_STATUS[result];
      await settleSimulatedPayment(payment.id, status);

      res.json({ id: payment.id, status });
    } catch (err) {
      next(err);
    }
  },
);
