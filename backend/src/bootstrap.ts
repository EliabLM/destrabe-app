import type { Server } from 'node:http';
import { createApp } from './app';
import type { Env } from './lib/env';
import { logger } from './lib/logger';
import {
  startServiceExpirySweeper,
  type ServiceExpirySweeper,
} from './jobs/serviceExpiry.job';
import { startAuthCleanup, type AuthCleanup } from './jobs/authCleanup.job';
import {
  PAYMENT_CHECK_EVERY_MS,
  startPaymentCheck,
} from './jobs/paymentCheck.job';
import {
  REFUND_NOTICE_EVERY_MS,
  startRefundCaseNotices,
} from './jobs/refundCaseNotice.job';
import {
  PHOTO_CLEANUP_EVERY_MS,
  startPhotoCleanup,
} from './jobs/photoCleanup.job';
import type { PeriodicJob } from './jobs/periodic';
import { photoStorageFromEnv, type PhotoStorage } from './lib/photoStorage';

export interface RunningServer {
  server: Server;
  expirySweeper: ServiceExpirySweeper;
  authCleanup: AuthCleanup;
  paymentCheck: PeriodicJob;
  refundNotices: PeriodicJob;
  photoCleanup: PeriodicJob;
  close(): Promise<void>;
}

type StartEnv = Pick<
  Env,
  'PORT' | 'NODE_ENV' | 'SERVICE_EXPIRY_SWEEP_SECONDS'
> &
  Partial<Pick<Env, 'PAYMENT_GATEWAY' | 'WOMPI_ENVIRONMENT' | 'PHOTO_BUCKET'>>;

export function startServer(
  env: StartEnv,
  startSweeper: (intervalMs: number) => ServiceExpirySweeper = (ms) =>
    startServiceExpirySweeper(ms),
  startCleanup: () => AuthCleanup = () => startAuthCleanup(),
  startCheck: (intervalMs: number) => PeriodicJob = (ms) =>
    startPaymentCheck(ms),
  startNotices: (intervalMs: number) => PeriodicJob = (ms) =>
    startRefundCaseNotices(ms),
  startPhotos: (storage: PhotoStorage, intervalMs: number) => PeriodicJob = (
    storage,
    ms,
  ) => startPhotoCleanup(storage, ms),
): RunningServer {
  const photoStorage = photoStorageFromEnv(env.PHOTO_BUCKET ?? null);
  const app = createApp({ photoStorage });
  const server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, env: env.NODE_ENV },
      'destrabe backend listening',
    );
    if (env.PAYMENT_GATEWAY) {
      logger.info(
        {
          event: 'payment_gateway',
          gateway: env.PAYMENT_GATEWAY,
          ...(env.PAYMENT_GATEWAY === 'wompi'
            ? { wompiEnvironment: env.WOMPI_ENVIRONMENT }
            : {}),
        },
        'payment gateway configured',
      );
    }
  });
  const expirySweeper = startSweeper(env.SERVICE_EXPIRY_SWEEP_SECONDS * 1000);
  const authCleanup = startCleanup();
  const paymentCheck =
    env.PAYMENT_GATEWAY === 'wompi'
      ? startCheck(PAYMENT_CHECK_EVERY_MS)
      : { stop: async () => {} };
  const refundNotices = startNotices(REFUND_NOTICE_EVERY_MS);
  const photoCleanup = photoStorage
    ? startPhotos(photoStorage, PHOTO_CLEANUP_EVERY_MS)
    : { stop: async () => {} };

  return {
    server,
    expirySweeper,
    authCleanup,
    paymentCheck,
    refundNotices,
    photoCleanup,
    close: async () => {
      await Promise.all([
        expirySweeper.stop(),
        authCleanup.stop(),
        paymentCheck.stop(),
        refundNotices.stop(),
        photoCleanup.stop(),
      ]);
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
