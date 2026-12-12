import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

const m = vi.hoisted(() => ({
  session: vi.fn(),
  serviceFindUnique: vi.fn(),
  serviceFindUniqueOrThrow: vi.fn(),
  serviceUpdateMany: vi.fn(),
}));

vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: m.session } },
  authHandler: vi.fn((_req, _res, next) => next()),
}));
vi.mock('../src/lib/prisma', () => ({
  prisma: {
    service: {
      findUnique: m.serviceFindUnique,
      findUniqueOrThrow: m.serviceFindUniqueOrThrow,
      updateMany: m.serviceUpdateMany,
    },
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  m.session.mockResolvedValue({ user: { id: 'client-user', role: 'CLIENT' } });
  m.serviceFindUnique.mockResolvedValue({
    id: 'svc-1',
    status: 'QUOTED',
    client: { id: 'cp-1', userId: 'client-user' },
    assignedOperatorProfileId: null,
  });
  m.serviceUpdateMany.mockResolvedValue({ count: 1 });
  m.serviceFindUniqueOrThrow.mockResolvedValue({
    id: 'svc-1',
    status: 'ACTIVE',
  });
});

describe('PATCH /services/:id/status con ACTIVE (#169)', () => {
  it('el dueño no activa su servicio QUOTED sin aceptar una cotización', async () => {
    const res = await request(createApp())
      .patch('/services/svc-1/status')
      .send({ status: 'ACTIVE' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    expect(m.serviceUpdateMany).not.toHaveBeenCalled();
  });
});
