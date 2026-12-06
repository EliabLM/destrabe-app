import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

/**
 * #17 — GET /api/operator/services (REQ-OS-001..005).
 * Supertest con sesión y Prisma simulados; el filtro real sobre Postgres
 * está en `db/operator.services.test.ts`.
 */

const session = vi.hoisted(() => vi.fn());
const profile = vi.hoisted(() => vi.fn());
const findMany = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: session } },
  authHandler: vi.fn((_req, _res, next) => next()),
}));
vi.mock('../src/lib/prisma', () => ({
  prisma: {
    operatorProfile: { findUnique: profile },
    service: { findMany },
  },
}));

const PATH = '/api/operator/services';
const as = (id: string, role = 'OPERATOR') =>
  session.mockResolvedValue({ user: { id, role } });

describe('GET /api/operator/services — acceso', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    profile.mockResolvedValue({ id: 'op-a' });
    findMany.mockResolvedValue([]);
  });

  it('responde 401 sin sesión y 403 a un cliente', async () => {
    session.mockResolvedValue(null);
    expect((await request(createApp()).get(PATH)).status).toBe(401);
    as('client-1', 'CLIENT');
    const res = await request(createApp()).get(PATH);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
    expect(findMany).not.toHaveBeenCalled();
  });

  it('devuelve una página vacía al operador sin perfil', async () => {
    as('op-user-new');
    profile.mockResolvedValue(null);
    const res = await request(createApp()).get(PATH);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], nextCursor: null });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('filtra por el perfil del operador de la sesión', async () => {
    as('op-user-b');
    profile.mockResolvedValue({ id: 'op-b' });
    const res = await request(createApp()).get(PATH);
    expect(res.status).toBe(200);
    expect(profile).toHaveBeenCalledWith({
      where: { userId: 'op-user-b' },
      select: { id: true },
    });
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      assignedOperatorProfileId: 'op-b',
    });
  });

  it('rechaza selectores de identidad y estados no permitidos', async () => {
    as('op-user-a');
    for (const query of [
      'operatorProfileId=op-b',
      'status=PENDING',
      'limit=0',
      'cursor=YWJj',
    ]) {
      const res = await request(createApp()).get(`${PATH}?${query}`);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('VALIDATION_ERROR');
    }
    expect(findMany).not.toHaveBeenCalled();
  });
});
