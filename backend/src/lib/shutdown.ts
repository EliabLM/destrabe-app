import type { Server } from 'node:http';
import type { Logger } from 'pino';

export interface ShutdownStep {
  name: string;
  close: () => unknown;
}

export interface ShutdownOptions {
  server: Server;
  logger: Logger;
  steps?: ShutdownStep[];
  disconnectDb: () => Promise<unknown>;
  timeoutMs?: number;
  exit?: (code: number) => void;
}

export const SHUTDOWN_TIMEOUT_MS = 8000;

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!server.listening) return resolve();
    server.close((err) => (err ? reject(err) : resolve()));
    server.closeIdleConnections();
  });
}

export function createShutdown(options: ShutdownOptions) {
  const {
    server,
    logger,
    steps = [],
    disconnectDb,
    timeoutMs = SHUTDOWN_TIMEOUT_MS,
    exit = (code) => process.exit(code),
  } = options;
  let running: Promise<void> | undefined;

  return function shutdown(signal: string): Promise<void> {
    if (running) return running;
    logger.info({ signal }, 'shutting down');
    const timer = setTimeout(() => {
      logger.error({ signal, timeoutMs }, 'shutdown timed out; forcing exit');
      exit(1);
    }, timeoutMs);
    timer.unref();

    running = (async () => {
      let code = 0;
      try {
        await closeServer(server);
      } catch (err) {
        code = 1;
        logger.error({ err }, 'failed to close HTTP server');
      }
      for (const step of steps) {
        try {
          await step.close();
        } catch (err) {
          code = 1;
          logger.error({ err, step: step.name }, 'shutdown step failed');
        }
      }
      try {
        await disconnectDb();
      } catch (err) {
        code = 1;
        logger.error({ err }, 'failed to disconnect database');
      }
      clearTimeout(timer);
      logger.info({ signal, code }, 'shutdown complete');
      exit(code);
    })();
    return running;
  };
}

type SignalSource = Pick<NodeJS.Process, 'once'>;

export function installShutdownHandlers(
  shutdown: (signal: string) => Promise<void>,
  proc: SignalSource = process,
): void {
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    proc.once(signal, () => void shutdown(signal));
  }
}
