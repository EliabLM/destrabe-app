import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { configFlagStore, setFeatureFlagStore } from '../src/lib/featureFlags';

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

describe('GET /api/operator/services — flag serviciosOperador (REQ-OS-006)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    profile.mockResolvedValue({ id: 'op-a' });
    findMany.mockResolvedValue([]);
  });

  it('responde 404 al operador con el flag apagado, sin consultar la base', async () => {
    setFeatureFlagStore(configFlagStore({}));
    as('op-user-a');
    const res = await request(createApp()).get(PATH);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
    expect(profile).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe('GET /api/operator/services — acceso', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setFeatureFlagStore(
      configFlagStore({ serviciosOperador: { mode: 'all' } }),
    );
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

const row = (id: string, createdAt = '2026-11-15T12:00:00.000Z') => ({
  id,
  type: 'BREAKDOWN',
  status: 'ACTIVE',
  originLat: 4.6,
  originLng: -74.1,
  originAddress: 'Calle 1',
  destLat: null,
  destLng: null,
  destAddress: null,
  description: 'Llanta pinchada',
  createdAt: new Date(createdAt),
  client: { user: { name: 'Ana', phoneNumber: '+573000000001' } },
  payment: { status: 'PENDING', amount: 120000 },
});

describe('GET /api/operator/services — lista', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setFeatureFlagStore(
      configFlagStore({ serviciosOperador: { mode: 'all' } }),
    );
    as('op-user-a');
    profile.mockResolvedValue({ id: 'op-a' });
  });

  it('devuelve origen, destino, contacto mínimo del cliente y pago', async () => {
    findMany.mockResolvedValue([
      { ...row('svc-1') },
      { ...row('svc-2'), payment: null },
    ]);
    const res = await request(createApp()).get(PATH);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [
        {
          id: 'svc-1',
          type: 'BREAKDOWN',
          status: 'ACTIVE',
          originLat: 4.6,
          originLng: -74.1,
          originAddress: 'Calle 1',
          destLat: null,
          destLng: null,
          destAddress: null,
          description: 'Llanta pinchada',
          createdAt: '2026-11-15T12:00:00.000Z',
          client: { name: 'Ana', phoneNumber: '+573000000001' },
          payment: { status: 'PENDING', amount: 120000 },
        },
        expect.objectContaining({ id: 'svc-2', payment: null }),
      ],
      nextCursor: null,
    });
  });

  it('filtra por estado cuando se pide', async () => {
    findMany.mockResolvedValue([]);
    await request(createApp()).get(`${PATH}?status=COMPLETED`);
    await request(createApp()).get(PATH);
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      assignedOperatorProfileId: 'op-a',
      status: 'COMPLETED',
    });
    expect(findMany.mock.calls[1][0].where).not.toHaveProperty('status');
  });

  it('pagina por cursor con desempate por id', async () => {
    findMany
      .mockResolvedValueOnce([row('b'), row('a')])
      .mockResolvedValueOnce([row('older', '2026-11-14T12:00:00.000Z')]);
    const first = await request(createApp()).get(`${PATH}?limit=1`);
    expect(first.body.items.map((x: { id: string }) => x.id)).toEqual(['b']);
    expect(first.body.nextCursor).toEqual(expect.any(String));
    expect(findMany.mock.calls[0][0]).toMatchObject({
      take: 2,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    const second = await request(createApp())
      .get(PATH)
      .query({ cursor: first.body.nextCursor, limit: '1' });
    expect(second.body.items.map((x: { id: string }) => x.id)).toEqual([
      'older',
    ]);
    expect(second.body.nextCursor).toBeNull();
    expect(findMany.mock.calls[1][0].where).toMatchObject({
      assignedOperatorProfileId: 'op-a',
      OR: [
        { createdAt: { lt: new Date('2026-11-15T12:00:00.000Z') } },
        { createdAt: new Date('2026-11-15T12:00:00.000Z'), id: { lt: 'b' } },
      ],
    });
  });
});
