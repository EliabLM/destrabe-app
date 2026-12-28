import type { Request, Response, NextFunction } from 'express';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { UserRole } from '@destrabe/shared';
import { createApp } from '../src/app';

const getSessionMock = vi.hoisted(() => vi.fn());

vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: getSessionMock } },
  authHandler: vi.fn((_req: Request, _res: Response, next: NextFunction) =>
    next(),
  ),
}));

const prismaFindUniqueMock = vi.hoisted(() => vi.fn());
const prismaCreateMock = vi.hoisted(() => vi.fn());
const prismaUpdateMock = vi.hoisted(() => vi.fn());
const prismaQueryRawMock = vi.hoisted(() => vi.fn(async () => [] as unknown[]));

vi.mock('../src/lib/prisma', () => {
  const client = {
    operatorProfile: {
      findUnique: prismaFindUniqueMock,
      create: prismaCreateMock,
      update: prismaUpdateMock,
    },
    $queryRaw: prismaQueryRawMock,
  };
  return {
    prisma: {
      ...client,
      $transaction: (run: (tx: typeof client) => unknown) => run(client),
    },
  };
});

function mockSession(
  overrides: Partial<{ id: string; phone: string; role: string }> = {},
) {
  const defaults = {
    id: 'user-op-1',
    phoneNumber: '+573001234567',
    role: UserRole.OPERATOR,
  };
  const s = { ...defaults, ...overrides };
  getSessionMock.mockResolvedValue({ user: s });
}

function noSession() {
  getSessionMock.mockResolvedValue(null);
}

const VALID_PROFILE_BODY = {
  truckType: 'grua',
  licensePlate: 'ABC123',
  vehicleTypes: ['CAR', 'VAN'],
};

const VALID_LOCATION_BODY = {
  lastLatitude: 4.6,
  lastLongitude: -74.0,
};

describe('POST /api/operator/profile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('responds 201 with created profile (happy path)', async () => {
    mockSession();
    prismaFindUniqueMock.mockResolvedValue(null);
    prismaCreateMock.mockResolvedValue({
      id: 'op-1',
      userId: 'user-op-1',
      truckType: 'grua',
      licensePlate: 'ABC123',
      photoUrl: null,
      available: false,
      rating: 0,
      ratingCount: 0,
      lastLatitude: null,
      lastLongitude: null,
      lastSeenAt: null,
      mpAccountId: null,
    });

    const res = await request(createApp())
      .post('/api/operator/profile')
      .send(VALID_PROFILE_BODY);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      id: 'op-1',
      truckType: 'grua',
      licensePlate: 'ABC123',
      available: false,
    });
    expect(prismaCreateMock).toHaveBeenCalledWith({
      data: {
        userId: 'user-op-1',
        truckType: 'grua',
        licensePlate: 'ABC123',
        vehicleTypes: ['CAR', 'VAN'],
        photoUrl: null,
        available: false,
        lastLatitude: null,
        lastLongitude: null,
      },
    });
  });

  it('responds 409 when profile already exists', async () => {
    mockSession();
    prismaFindUniqueMock.mockResolvedValue({
      id: 'op-existing',
      userId: 'user-op-1',
    });

    const res = await request(createApp())
      .post('/api/operator/profile')
      .send(VALID_PROFILE_BODY);

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      error: 'Profile already exists',
      code: 'PROFILE_ALREADY_EXISTS',
    });
    expect(prismaCreateMock).not.toHaveBeenCalled();
  });

  it('responds 401 without Bearer token', async () => {
    noSession();

    const res = await request(createApp())
      .post('/api/operator/profile')
      .send(VALID_PROFILE_BODY);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('responds 403 with CLIENT role', async () => {
    mockSession({ role: UserRole.CLIENT });

    const res = await request(createApp())
      .post('/api/operator/profile')
      .send(VALID_PROFILE_BODY);

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('PATCH /api/operator/location', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('responds 200 with updated location (happy path)', async () => {
    mockSession();
    prismaFindUniqueMock.mockResolvedValue({ id: 'op-1', userId: 'user-op-1' });
    prismaUpdateMock.mockResolvedValue({
      id: 'op-1',
      userId: 'user-op-1',
      lastLatitude: 4.6,
      lastLongitude: -74.0,
      available: false,
      lastSeenAt: new Date().toISOString(),
    });

    const res = await request(createApp())
      .patch('/api/operator/location')
      .send(VALID_LOCATION_BODY);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      lastLatitude: 4.6,
      lastLongitude: -74.0,
    });
  });

  it('updates lastSeenAt on location update', async () => {
    mockSession();
    prismaFindUniqueMock.mockResolvedValue({ id: 'op-1', userId: 'user-op-1' });
    prismaUpdateMock.mockResolvedValue({
      id: 'op-1',
      userId: 'user-op-1',
      lastLatitude: 4.6,
      lastLongitude: -74.0,
      available: false,
      lastSeenAt: new Date().toISOString(),
    });

    await request(createApp())
      .patch('/api/operator/location')
      .send(VALID_LOCATION_BODY);

    expect(prismaUpdateMock).toHaveBeenCalled();
    const updateArgs = prismaUpdateMock.mock.calls[0][0];
    expect(updateArgs.data.lastSeenAt).toBeDefined();
    expect(updateArgs.data.lastSeenAt).toBeInstanceOf(Date);
  });

  it('responds 401 without Bearer token', async () => {
    noSession();

    const res = await request(createApp())
      .patch('/api/operator/location')
      .send(VALID_LOCATION_BODY);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('responds 403 with CLIENT role', async () => {
    mockSession({ role: UserRole.CLIENT });

    const res = await request(createApp())
      .patch('/api/operator/location')
      .send(VALID_LOCATION_BODY);

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('apaga la disponibilidad sin coordenadas y no toca el punto', async () => {
    mockSession();
    prismaFindUniqueMock.mockResolvedValue({
      id: 'op-1',
      userId: 'user-op-1',
      available: true,
    });
    prismaUpdateMock.mockResolvedValue({ id: 'op-1', available: false });

    const res = await request(createApp())
      .patch('/api/operator/location')
      .send({ available: false });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ available: false });
    const { data } = prismaUpdateMock.mock.calls[0][0];
    expect(data.available).toBe(false);
    expect(data.lastLatitude).toBeUndefined();
    expect(data.lastLongitude).toBeUndefined();
  });

  it.each([
    {},
    { available: true },
    { available: false, lastLatitude: 4.6 },
    { available: false, lastLongitude: -74.0 },
  ])('responds 400 with %j', async (body) => {
    mockSession();

    const res = await request(createApp())
      .patch('/api/operator/location')
      .send(body);

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(prismaUpdateMock).not.toHaveBeenCalled();
  });

  it('responds 404 when operator profile does not exist', async () => {
    mockSession();
    prismaFindUniqueMock.mockResolvedValue(null);

    const res = await request(createApp())
      .patch('/api/operator/location')
      .send(VALID_LOCATION_BODY);

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('perfil y ubicación de una cuenta eliminada', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaQueryRawMock.mockResolvedValue([{ deletedAt: new Date() }]);
  });

  it.each([
    ['post', '/api/operator/profile', VALID_PROFILE_BODY],
    ['patch', '/api/operator/location', VALID_LOCATION_BODY],
  ] as const)('%s %s responde 409 y no escribe', async (method, path, body) => {
    mockSession();

    const res = await request(createApp())[method](path).send(body);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INVALID_TRANSITION');
    expect(prismaCreateMock).not.toHaveBeenCalled();
    expect(prismaUpdateMock).not.toHaveBeenCalled();
  });
});
