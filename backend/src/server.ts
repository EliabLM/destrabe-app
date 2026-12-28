import { startServer } from './bootstrap';
import { parseEnv } from './lib/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { waitForBackgroundChecks } from './services/paymentCheck';
import { createShutdown, installShutdownHandlers } from './lib/shutdown';

const running = startServer(parseEnv());

installShutdownHandlers(
  createShutdown({
    server: running.server,
    logger,
    steps: [
      {
        name: 'service-expiry-sweeper',
        close: () => running.expirySweeper.stop(),
      },
      {
        name: 'auth-cleanup',
        close: () => running.authCleanup.stop(),
      },
      {
        name: 'payment-check',
        close: () => running.paymentCheck.stop(),
      },
      {
        name: 'payment-return-checks',
        close: () => waitForBackgroundChecks(),
      },
      {
        name: 'refund-case-notices',
        close: () => running.refundNotices.stop(),
      },
      {
        name: 'photo-cleanup',
        close: () => running.photoCleanup.stop(),
      },
    ],
    disconnectDb: () => prisma.$disconnect(),
  }),
);
