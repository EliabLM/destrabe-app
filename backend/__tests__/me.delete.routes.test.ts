import type { Request, Response, NextFunction } from 'express';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';

const getSessionMock = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: getSessionMock } },
  authHandler: vi.fn((_req: Request, _res: Response, next: NextFunction) =>
    next(),
  ),
}));
vi.mock('../src/lib/prisma', () => ({ prisma: {} }));
const deleteAccountMock = vi.hoisted(() => vi.fn());
vi.mock('../src/services/accountDeletion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/services/accountDeletion')>()),
  deleteAccount: deleteAccountMock,
}));

import { createApp } from '../src/app';
import {
  ActiveServiceError,
  PendingRefundError,
} from '../src/services/accountDeletion';

const app = createApp();

beforeEach(() => {
  deleteAccountMock.mockReset();
  getSessionMock.mockResolvedValue({
    user: { id: 'u1', phoneNumber: '+573001234567', role: 'CLIENT' },
  });
});

describe('DELETE /api/me (REQ-LEG-006, 008, 009)', () => {
  it('sin sesión responde 401 y no borra nada', async () => {
    getSessionMock.mockResolvedValue(null);
    const res = await request(app).delete('/api/me');
    expect(res.status).toBe(401);
    expect(deleteAccountMock).not.toHaveBeenCalled();
  });

  it('borra la cuenta de la sesión y responde 204', async () => {
    deleteAccountMock.mockResolvedValue(undefined);
    const res = await request(app).delete('/api/me');
    expect(res.status).toBe(204);
    expect(deleteAccountMock).toHaveBeenCalledWith('u1');
  });

  it('con un servicio activo responde 409 ACTIVE_SERVICE', async () => {
    deleteAccountMock.mockRejectedValue(new ActiveServiceError());
    const res = await request(app).delete('/api/me');
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ACTIVE_SERVICE');
  });

  it('con una devolución pendiente responde cuánto se debe (#249)', async () => {
    deleteAccountMock.mockRejectedValue(new PendingRefundError(9500));
    const res = await request(app).delete('/api/me');
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: 'PENDING_REFUND', amount: 9500 });
  });
});
