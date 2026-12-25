import type { Server } from 'node:http';
import { createApp } from './app';
import type { Env } from './lib/env';
import { logger } from './lib/logger';
import {
  startServiceExpirySweeper,
  type ServiceExpirySweeper,
} from './jobs/serviceExpiry.job';
import { startAuthCleanup, type AuthCleanup } from './jobs/authCleanup.job';

export interface RunningServer {
  server: Server;
  expirySweeper: ServiceExpirySweeper;
  authCleanup: AuthCleanup;
  close(): Promise<void>;
}

type StartEnv = Pick<
  Env,
  'PORT' | 'NODE_ENV' | 'SERVICE_EXPIRY_SWEEP_SECONDS'
> &
  Partial<Pick<Env, 'PAYMENT_GATEWAY' | 'WOMPI_ENVIRONMENT'>>;

export function startServer(
  env: StartEnv,
  startSweeper: (intervalMs: number) => ServiceExpirySweeper = (ms) =>
    startServiceExpirySweeper(ms),
  startCleanup: () => AuthCleanup = () => startAuthCleanup(),
): RunningServer {
  const app = createApp();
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

  return {
    server,
    expirySweeper,
    authCleanup,
    close: async () => {
      await Promise.all([expirySweeper.stop(), authCleanup.stop()]);
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
