import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { router } from './routes';
import { env } from './lib/env';
import { logger as defaultLogger } from './lib/logger';
import { notFound } from './middleware/notFound';
import { errorHandler } from './middleware/errorHandler';
import { parseTrustProxy } from './middleware/clientIp';
import { createRequestLogger } from './middleware/requestLogger';
import { photoStorageFromEnv, type PhotoStorage } from './lib/photoStorage';

export interface AppOptions {
  logger?: Logger;
  photoStorage?: PhotoStorage | null;
}

export function createApp(options: AppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.locals.photoStorage =
    options.photoStorage === undefined
      ? photoStorageFromEnv(env.PHOTO_BUCKET)
      : options.photoStorage;
  app.set('trust proxy', parseTrustProxy(env.TRUST_PROXY));
  app.use(createRequestLogger(options.logger ?? defaultLogger));
  app.use(helmet());
  app.use(express.json());
  app.use(cors({ origin: env.CORS_ORIGIN }));
  app.use(router);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
