import { describe, it, expect, vi, afterEach } from 'vitest';
import type { AddressInfo } from 'node:net';
import { once } from 'node:events';
import { captured } from './helpers/mockLogger';

vi.mock('../src/lib/logger', async (orig) =>
  (await import('./helpers/mockLogger')).withCapturedLogger(await orig()),
);

const expireMock = vi.hoisted(() => vi.fn().mockResolvedValue(0));
vi.mock('../src/jobs/serviceExpiry.job', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../src/jobs/serviceExpiry.job')>();
  return {
    ...actual,
    startServiceExpirySweeper: vi.fn((ms: number) =>
      actual.startServiceExpirySweeper(ms, expireMock),
    ),
  };
});

import { startServer, type RunningServer } from '../src/bootstrap';
import { startServiceExpirySweeper } from '../src/jobs/serviceExpiry.job';

let running: RunningServer | undefined;

afterEach(async () => {
  await running?.close();
  running = undefined;
  vi.clearAllMocks();
});

describe('startServer', () => {
  it('starts the HTTP server and the expiry sweeper', async () => {
    captured.clear();
    running = startServer({
      PORT: 0,
      NODE_ENV: 'test',
      SERVICE_EXPIRY_SWEEP_SECONDS: 30,
    });
    await once(running.server, 'listening');

    expect((running.server.address() as AddressInfo).port).toBeGreaterThan(0);
    expect(captured.entries()).toContainEqual(
      expect.objectContaining({
        level: 30,
        msg: 'destrabe backend listening',
        env: 'test',
        port: expect.any(Number),
      }),
    );
    expect(startServiceExpirySweeper).toHaveBeenCalledWith(30_000);
    expect(expireMock).toHaveBeenCalledTimes(1);
  });

  it('stops the sweeper and the server on close', async () => {
    const stop = vi.fn().mockResolvedValue(undefined);
    running = startServer(
      { PORT: 0, NODE_ENV: 'test', SERVICE_EXPIRY_SWEEP_SECONDS: 60 },
      () => ({ stop }),
    );
    await once(running.server, 'listening');

    await running.close();
    running = undefined;
    expect(stop).toHaveBeenCalledOnce();
  });
});

describe('pasarela al arrancar (#236)', () => {
  it('con Wompi deja en el log el ambiente de las llaves', async () => {
    captured.clear();
    running = startServer(
      {
        PORT: 0,
        NODE_ENV: 'test',
        SERVICE_EXPIRY_SWEEP_SECONDS: 60,
        PAYMENT_GATEWAY: 'wompi',
        WOMPI_ENVIRONMENT: 'sandbox',
      },
      undefined,
      undefined,
      () => ({ stop: vi.fn().mockResolvedValue(undefined) }),
    );
    await once(running.server, 'listening');

    expect(captured.entries()).toContainEqual(
      expect.objectContaining({
        event: 'payment_gateway',
        gateway: 'wompi',
        wompiEnvironment: 'sandbox',
      }),
    );
  });

  it('con el stub dice que el pago es simulado', async () => {
    captured.clear();
    running = startServer({
      PORT: 0,
      NODE_ENV: 'test',
      SERVICE_EXPIRY_SWEEP_SECONDS: 60,
      PAYMENT_GATEWAY: 'stub',
    });
    await once(running.server, 'listening');

    const line = captured.entries().find((e) => e.event === 'payment_gateway');
    expect(line).toMatchObject({ gateway: 'stub' });
    expect(line).not.toHaveProperty('wompiEnvironment');
  });
});

describe('consulta de pagos en Wompi (#237)', () => {
  it('con Wompi arranca la consulta cada 15 segundos y la detiene al cerrar', async () => {
    const stop = vi.fn().mockResolvedValue(undefined);
    const startCheck = vi.fn(() => ({ stop }));
    running = startServer(
      {
        PORT: 0,
        NODE_ENV: 'test',
        SERVICE_EXPIRY_SWEEP_SECONDS: 60,
        PAYMENT_GATEWAY: 'wompi',
        WOMPI_ENVIRONMENT: 'sandbox',
      },
      undefined,
      undefined,
      startCheck,
    );
    await once(running.server, 'listening');

    expect(startCheck).toHaveBeenCalledWith(15_000);
    await running.paymentCheck.stop();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('con el stub no consulta', async () => {
    const startCheck = vi.fn(() => ({ stop: vi.fn() }));
    running = startServer(
      {
        PORT: 0,
        NODE_ENV: 'test',
        SERVICE_EXPIRY_SWEEP_SECONDS: 60,
        PAYMENT_GATEWAY: 'stub',
      },
      undefined,
      undefined,
      startCheck,
    );
    await once(running.server, 'listening');

    expect(startCheck).not.toHaveBeenCalled();
    await expect(running.paymentCheck.stop()).resolves.toBeUndefined();
  });
});

describe('limpieza de caducados (#25)', () => {
  it('se detiene al cerrar, junto con el barrido', async () => {
    const stopCleanup = vi.fn().mockResolvedValue(undefined);
    running = startServer(
      { PORT: 0, NODE_ENV: 'test', SERVICE_EXPIRY_SWEEP_SECONDS: 60 },
      () => ({ stop: vi.fn().mockResolvedValue(undefined) }),
      () => ({ stop: stopCleanup }),
    );
    await once(running.server, 'listening');
    expect(running.authCleanup).toBeDefined();

    await running.close();
    running = undefined;
    expect(stopCleanup).toHaveBeenCalledOnce();
  });
});

describe('correo de devoluciones (#248)', () => {
  it('arranca con cualquier pasarela, cada 30 segundos, y se detiene al cerrar', async () => {
    const stop = vi.fn().mockResolvedValue(undefined);
    const startNotices = vi.fn(() => ({ stop }));
    running = startServer(
      {
        PORT: 0,
        NODE_ENV: 'test',
        SERVICE_EXPIRY_SWEEP_SECONDS: 60,
        PAYMENT_GATEWAY: 'stub',
      },
      undefined,
      undefined,
      undefined,
      startNotices,
    );
    await once(running.server, 'listening');
    expect(startNotices).toHaveBeenCalledWith(30_000);
    expect(running.refundNotices).toBeDefined();

    await running.close();
    running = undefined;
    expect(stop).toHaveBeenCalledOnce();
  });
});

describe('borrado de fotos (#294)', () => {
  const PHOTO_BUCKET = {
    endpoint: 'http://127.0.0.1:9',
    region: 'sa-bogota-1',
    bucket: 'fotos',
    accessKeyId: 'llave',
    secretAccessKey: 'secreto',
  };

  it('con bucket arranca cada 15 minutos y se detiene al cerrar', async () => {
    const stop = vi.fn().mockResolvedValue(undefined);
    const startPhotos = vi.fn(() => ({ stop }));
    running = startServer(
      {
        PORT: 0,
        NODE_ENV: 'test',
        SERVICE_EXPIRY_SWEEP_SECONDS: 60,
        PHOTO_BUCKET,
      },
      undefined,
      undefined,
      undefined,
      undefined,
      startPhotos,
    );
    await once(running.server, 'listening');
    expect(startPhotos).toHaveBeenCalledWith(expect.any(Object), 900_000);
    expect(running.photoCleanup).toBeDefined();

    await running.close();
    running = undefined;
    expect(stop).toHaveBeenCalledOnce();
  });

  it('sin bucket no arranca', async () => {
    const startPhotos = vi.fn(() => ({ stop: vi.fn() }));
    running = startServer(
      { PORT: 0, NODE_ENV: 'test', SERVICE_EXPIRY_SWEEP_SECONDS: 60 },
      undefined,
      undefined,
      undefined,
      undefined,
      startPhotos,
    );
    await once(running.server, 'listening');

    expect(startPhotos).not.toHaveBeenCalled();
    await expect(running.photoCleanup.stop()).resolves.toBeUndefined();
  });
});

describe('close', () => {
  it('waits for the sweep in progress before closing the server', async () => {
    let finishSweep: () => void = () => {};
    const stop = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishSweep = resolve;
        }),
    );
    running = startServer(
      { PORT: 0, NODE_ENV: 'test', SERVICE_EXPIRY_SWEEP_SECONDS: 60 },
      () => ({ stop }),
    );
    await once(running.server, 'listening');
    const closeSpy = vi.spyOn(running.server, 'close');

    let closed = false;
    const closing = running.close().then(() => {
      closed = true;
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(stop).toHaveBeenCalledOnce();
    expect(closeSpy).not.toHaveBeenCalled();
    expect(closed).toBe(false);

    finishSweep();
    await closing;
    expect(closeSpy).toHaveBeenCalledOnce();
    running = undefined;
  });
});
