import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { Request, Response, NextFunction } from 'express';
import { createApp } from '../src/app';
import { captureLogs } from './helpers/logCapture';

const { getSession, issue, redeem } = vi.hoisted(() => ({
  getSession: vi.fn(),
  issue: vi.fn(),
  redeem: vi.fn(),
}));
vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession } },
  authHandler: (_req: Request, _res: Response, next: NextFunction) => next(),
}));
vi.mock('../src/services/operatorInvitation', () => ({
  issueInvitation: issue,
  redeemInvitation: redeem,
}));

beforeEach(() => {
  vi.resetAllMocks();
  getSession.mockResolvedValue({
    user: { id: 'actor', role: 'CLIENT', phoneNumber: '+573012345678' },
    session: { id: 'session-id' },
  });
});

describe('HTTP invitaciones', () => {
  it('sin sesión rechaza ambos endpoints', async () => {
    getSession.mockResolvedValue(null);
    expect(
      (
        await request(createApp())
          .post('/api/admin/operator-invitations')
          .send({ phoneNumber: '+573012345678' })
      ).status,
    ).toBe(401);
    expect(
      (
        await request(createApp())
          .post('/api/operator/invitations/redeem')
          .send({ token: 'a'.repeat(64) })
      ).status,
    ).toBe(401);
  });
  it('emisor no ADMIN según DB no puede emitir; no acepta role extra', async () => {
    issue.mockResolvedValue({ status: 'forbidden' });
    expect(
      (
        await request(createApp())
          .post('/api/admin/operator-invitations')
          .send({ phoneNumber: '+573012345678' })
      ).status,
    ).toBe(403);
    expect(issue).toHaveBeenCalledWith('actor', '+573012345678', 'session-id');
    expect(
      (
        await request(createApp())
          .post('/api/admin/operator-invitations')
          .send({ phoneNumber: '+573012345678', role: 'ADMIN' })
      ).status,
    ).toBe(400);
  });
  it('rechaza con 400 números que no son móvil colombiano, sin llamar al servicio', async () => {
    issue.mockClear();
    for (const phoneNumber of [
      '+56912345678',
      '+14155550123',
      '+572012345678',
    ]) {
      const res = await request(createApp())
        .post('/api/admin/operator-invitations')
        .send({ phoneNumber });
      expect(res.status).toBe(400);
    }
    expect(issue).not.toHaveBeenCalled();
  });
  it('entrega token una vez sin cache y jamás en GET /api/me', async () => {
    issue.mockResolvedValue({
      status: 'issued',
      token: 'a'.repeat(64),
      tokenHash: 'b'.repeat(64),
      expiresAt: new Date(),
    });
    const res = await request(createApp())
      .post('/api/admin/operator-invitations')
      .send({ phoneNumber: '+573012345678' });
    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.token).toBe('a'.repeat(64));
    expect(JSON.stringify(res.body)).not.toContain('b'.repeat(64));
  });
  it('no acepta identidad/rol en canje y devuelve fallo uniforme de invitación', async () => {
    redeem.mockResolvedValue('invalid');
    const res = await request(createApp())
      .post('/api/operator/invitations/redeem')
      .send({ token: 'a'.repeat(64) });
    expect(res.status).toBe(400);
    expect(redeem).toHaveBeenCalledWith('session-id', 'a'.repeat(64));
    expect(
      (
        await request(createApp())
          .post('/api/operator/invitations/redeem')
          .send({ token: 'a'.repeat(64), userId: 'other' })
      ).status,
    ).toBe(400);
  });
  it('canje exitoso y rate limit', async () => {
    redeem.mockResolvedValueOnce('redeemed').mockResolvedValueOnce('limited');
    expect(
      (
        await request(createApp())
          .post('/api/operator/invitations/redeem')
          .send({ token: 'a'.repeat(64) })
      ).status,
    ).toBe(200);
    expect(
      (
        await request(createApp())
          .post('/api/operator/invitations/redeem')
          .send({ token: 'a'.repeat(64) })
      ).status,
    ).toBe(429);
  });
});

const TOKEN = 'c0ffee1a2b3c4d5e'.repeat(4);
const PHONE = '+573012345678';
const ROUTES = [
  {
    name: 'emisión',
    path: '/api/admin/operator-invitations',
    body: { phoneNumber: PHONE },
    service: issue,
  },
  {
    name: 'canje',
    path: '/api/operator/invitations/redeem',
    body: { token: TOKEN },
    service: redeem,
  },
];
const LEAKS: [string, () => unknown][] = [
  ['el mensaje', () => new Error(`token ${TOKEN} de ${PHONE}`)],
  [
    'la causa',
    () =>
      new Error('falló', { cause: new Error(`${TOKEN} ${PHONE.slice(3)}`) }),
  ],
  [
    'propiedades del primer nivel',
    () =>
      Object.assign(new Error('falló'), { token: TOKEN, phoneNumber: PHONE }),
  ],
  [
    'propiedades muy anidadas',
    () =>
      Object.assign(new Error('falló'), {
        meta: {
          driverAdapterError: {
            cause: { detail: `Key (phoneNumber)=(${PHONE}) ${TOKEN}` },
            values: [TOKEN, PHONE],
          },
        },
      }),
  ],
  ['un valor que no es Error', () => `token ${TOKEN} de ${PHONE}`],
];

describe.each(ROUTES)(
  'fallo inesperado en $name',
  ({ path, body, service }) => {
    async function fail(error: unknown) {
      service.mockRejectedValue(error);
      const logs = captureLogs();
      const res = await request(createApp({ logger: logs.logger }))
        .post(path)
        .send(body);
      return { res, logs };
    }

    it('responde 500 genérico con requestId y deja el error en el log', async () => {
      const { res, logs } = await fail(new Error('se cayó la base'));

      expect(res.status).toBe(500);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toEqual({
        error: 'Internal Server Error',
        code: 'INTERNAL_ERROR',
        requestId: expect.any(String),
      });
      expect(
        logs.entries().filter((entry) => entry.level === 50),
      ).toMatchObject([
        {
          req: { id: res.body.requestId },
          err: { message: 'se cayó la base' },
        },
      ]);
    });

    it.each(LEAKS)('no registra token ni teléfono en %s', async (_, leak) => {
      const { res, logs } = await fail(leak());

      expect(res.status).toBe(500);
      expect(logs.entries().some((entry) => entry.level === 50)).toBe(true);
      expect(logs.text()).not.toContain(TOKEN);
      expect(logs.text()).not.toContain(PHONE.slice(3));
    });
  },
);
