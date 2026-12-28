import { describe, it, expect, vi, beforeEach } from 'vitest';

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  $executeRaw: vi.fn(),
  user: { findUnique: vi.fn(), update: vi.fn() },
  service: { count: vi.fn(), updateMany: vi.fn() },
  payment: { count: vi.fn() },
  refundCase: { aggregate: vi.fn() },
  paymentAttempt: { aggregate: vi.fn() },
  clientProfile: { findUnique: vi.fn() },
  operatorProfile: { findUnique: vi.fn(), update: vi.fn() },
  session: { deleteMany: vi.fn() },
  account: { deleteMany: vi.fn() },
  verification: { deleteMany: vi.fn() },
  operatorInvitation: { deleteMany: vi.fn() },
}));
vi.mock('../src/lib/prisma', () => ({
  prisma: { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) },
}));

import {
  ActiveServiceError,
  deleteAccount,
  PendingRefundError,
} from '../src/services/accountDeletion';

beforeEach(() => {
  vi.clearAllMocks();
  tx.user.findUnique.mockResolvedValue({
    id: 'u1',
    phoneNumber: '+573001230000',
    deletedAt: null,
  });
  tx.clientProfile.findUnique.mockResolvedValue({ id: 'c1' });
  tx.operatorProfile.findUnique.mockResolvedValue({ id: 'o1' });
  tx.service.count.mockResolvedValue(0);
  tx.payment.count.mockResolvedValue(0);
});

describe('deleteAccount', () => {
  it('anonimiza el usuario y borra sesiones, cuentas, OTP e invitaciones', async () => {
    await deleteAccount('u1');
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: expect.objectContaining({
        phoneNumber: null,
        name: null,
        email: null,
        image: null,
        phoneNumberVerified: false,
        deletedAt: expect.any(Date),
      }),
    });
    expect(tx.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(tx.account.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
    });
    expect(tx.verification.deleteMany).toHaveBeenCalledWith({
      where: { identifier: 'phone-number-otp-+573001230000' },
    });
    expect(tx.operatorInvitation.deleteMany).toHaveBeenCalled();
    expect(tx.operatorProfile.update).toHaveBeenCalledWith({
      where: { id: 'o1' },
      data: expect.objectContaining({
        available: false,
        lastLatitude: null,
        lastLongitude: null,
        mpAccountId: null,
      }),
    });
    const data = tx.operatorProfile.update.mock.calls[0][0].data;
    expect(data).not.toHaveProperty('photoUrl');
  });

  it('cancela los servicios PENDING y QUOTED del cliente', async () => {
    await deleteAccount('u1');
    expect(tx.service.updateMany).toHaveBeenCalledWith({
      where: { clientProfileId: 'c1', status: { in: ['PENDING', 'QUOTED'] } },
      data: { status: 'CANCELLED' },
    });
  });

  it('quita ubicaciones, descripción y foto de los servicios del cliente', async () => {
    await deleteAccount('u1');
    expect(tx.service.updateMany).toHaveBeenCalledWith({
      where: { clientProfileId: 'c1', status: { not: 'ACTIVE' } },
      data: {
        originLat: 0,
        originLng: 0,
        originAddress: null,
        destLat: null,
        destLng: null,
        destAddress: null,
        originReference: null,
        destReference: null,
        description: null,
      },
    });
  });

  it('#190: bloquea la fila del usuario antes de leer sus servicios', async () => {
    await deleteAccount('u1');
    const [sql, id] = tx.$queryRaw.mock.calls[0]!;
    expect(sql.join('?')).toContain('FROM "User" WHERE id = ? FOR UPDATE');
    expect(id).toBe('u1');
    expect(tx.$queryRaw.mock.invocationCallOrder[0]!).toBeLessThan(
      tx.service.count.mock.invocationCallOrder[0]!,
    );
  });

  it('cuenta los servicios ACTIVE y por confirmar del cliente (#231)', async () => {
    await deleteAccount('u1');
    expect(tx.service.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        status: { in: ['AWAITING_PAYMENT', 'ACTIVE'] },
      }),
    });
  });

  it('con un servicio ACTIVE no cambia nada', async () => {
    tx.service.count.mockResolvedValue(1);
    await expect(deleteAccount('u1')).rejects.toBeInstanceOf(
      ActiveServiceError,
    );
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.session.deleteMany).not.toHaveBeenCalled();
  });

  it('con una devolución pendiente no cambia nada (#246)', async () => {
    tx.payment.count.mockResolvedValue(1);
    tx.refundCase.aggregate.mockResolvedValue({ _sum: { amount: 9500 } });
    tx.paymentAttempt.aggregate.mockResolvedValue({
      _sum: { receivedAmount: null },
    });
    const failure = await deleteAccount('u1').catch((err: unknown) => err);
    expect(failure).toBeInstanceOf(PendingRefundError);
    expect(failure).toMatchObject({ details: { amount: 9500 } });
    expect(tx.service.updateMany).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.session.deleteMany).not.toHaveBeenCalled();
  });

  it('sin perfil de cliente no busca devoluciones (#246)', async () => {
    tx.clientProfile.findUnique.mockResolvedValue(null);
    await deleteAccount('u1');
    expect(tx.payment.count).not.toHaveBeenCalled();
    expect(tx.user.update).toHaveBeenCalled();
  });

  it('una cuenta ya borrada no hace nada', async () => {
    tx.user.findUnique.mockResolvedValue({ id: 'u1', deletedAt: new Date() });
    await deleteAccount('u1');
    expect(tx.user.update).not.toHaveBeenCalled();
  });
});
