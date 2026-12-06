import { Router } from 'express';
import { healthRouter } from './health.routes';
import { authHandler } from '../lib/auth';
import { normalizeClientIp } from '../middleware/clientIp';
import { servicesRouter } from './services.routes';
import { serviceQuotesRouter, quotesAcceptRouter } from './quotes.routes';
import { paymentsRouter } from './payments.routes';
import { operatorRouter } from './operator.routes';
import { meRouter } from './me.routes';
import { invitationRouter } from './invitations.routes';
import { legalRouter } from './legal.routes';

export const router = Router();

router.use(healthRouter);
// Better Auth: monta todos los endpoints bajo /api/auth/* (cambio-003 / REQ-006).
// `authHandler` (toNodeHandler(auth.handler)) reconstruye la URL completa a
// partir de `req.baseUrl`+`req.url`, así que el prefijo de Express no rompe
// el basePath `/api/auth` que espera Better Auth internamente.
// DCC-05: IP del cliente (Express + trust proxy) en un único X-Forwarded-For.
router.use('/api/auth', normalizeClientIp, authHandler);

// Services: monta servicios bajo /services (cambio-004 / T7).
router.use('/services', servicesRouter);

// Quotes: dual mount (cambio-005 / T5, design §D1).
// serviceQuotesRouter bajo /services → /:id/quotes (POST, GET).
// quotesAcceptRouter bajo /quotes → /:id/accept (POST).
router.use('/services', serviceQuotesRouter);
router.use('/quotes', quotesAcceptRouter);

// Payments: monta pagos bajo /payments (cambio-006 / T6).
// POST /:id/init — CLIENT dueño inicia pago
// POST /webhook  — público con X-Webhook-Token
router.use('/payments', paymentsRouter);

// Operator: monta rutas de operador bajo /api/operator (cambio-008 / T4).
// POST /api/operator/profile  — crear perfil
// PATCH /api/operator/location — actualizar ubicación
router.use('/api/operator', operatorRouter);

// /me: monta sesión compuesta bajo /api/me (cambio-008 / T5).
// GET /api/me — hidratación de sesión (user + perfiles)
router.use('/api/me', meRouter);
router.use('/api', invitationRouter);

// Textos legales públicos: GET /legal/privacidad y /legal/terminos (DCC-14).
router.use('/legal', legalRouter);
