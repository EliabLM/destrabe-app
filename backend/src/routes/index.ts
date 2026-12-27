import { Router } from 'express';
import { healthRouter } from './health.routes';
import { authHandler } from '../lib/auth';
import { normalizeClientIp } from '../middleware/clientIp';
import { servicesRouter } from './services.routes';
import { serviceQuotesRouter, quotesAcceptRouter } from './quotes.routes';
import { paymentsRouter } from './payments.routes';
import { operatorRouter } from './operator.routes';
import { meRouter } from './me.routes';
import { adminRefundCasesRouter } from './admin.routes';
import { invitationRouter } from './invitations.routes';
import { legalRouter } from './legal.routes';
import { photosRouter } from './photos.routes';

export const router = Router();

router.use(healthRouter);
router.use('/api/auth', normalizeClientIp, authHandler);

router.use(photosRouter);
router.use('/services', servicesRouter);

router.use('/services', serviceQuotesRouter);
router.use('/quotes', quotesAcceptRouter);

router.use('/payments', paymentsRouter);

router.use('/api/operator', operatorRouter);

router.use('/api/me', meRouter);
router.use('/api/admin/refund-cases', adminRefundCasesRouter);
router.use('/api', invitationRouter);

router.use('/legal', legalRouter);
