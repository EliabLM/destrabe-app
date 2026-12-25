import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma, resetDb } from './helpers';
import {
  ActiveServiceError,
  deleteAccount,
} from '../../src/services/accountDeletion';

const phone = '+573001230000';

beforeAll(async () => {
  await prisma.$connect();
});
beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

async function seedClientWithPaidService(
  status: 'COMPLETED' | 'ACTIVE' | 'AWAITING_PAYMENT',
) {
  const user = await prisma.user.create({
    data: {
      phoneNumber: phone,
      name: 'Ana',
      email: 'ana@example.com',
      image: 'https://x/y.png',
      phoneNumberVerified: true,
      termsVersion: '2026-12-06',
      termsAcceptedAt: new Date(),
    },
  });
  await prisma.session.create({
    data: {
      userId: user.id,
      token: 't1',
      expiresAt: new Date(Date.now() + 3600000),
    },
  });
  await prisma.account.create({
    data: { userId: user.id, accountId: 'a', providerId: 'phone' },
  });
  await prisma.verification.create({
    data: {
      identifier: `phone-number-otp-${phone}`,
      value: '123456:0',
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  const client = await prisma.clientProfile.create({
    data: { userId: user.id },
  });
  const service = await prisma.service.create({
    data: {
      clientProfileId: client.id,
      type: 'BREAKDOWN',
      status,
      originLat: 10.39,
      originLng: -75.48,
      expiresAt: new Date(Date.now() + 3600000),
    },
  });
  const payment = await prisma.payment.create({
    data: {
      serviceId: service.id,
      amount: 100000,
      commission: 10000,
      operatorAmount: 90000,
      status: 'CONFIRMED',
    },
  });
  return { user, client, service, payment };
}

describe('borrado de cuenta en DB (REQ-LEG-006 a 008)', () => {
  it('anonimiza al usuario, revoca la sesión y conserva servicios y pagos', async () => {
    const { user, service, payment } =
      await seedClientWithPaidService('COMPLETED');

    await deleteAccount(user.id);

    const after = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(after.phoneNumber).toBeNull();
    expect(after.name).toBeNull();
    expect(after.email).toBeNull();
    expect(after.image).toBeNull();
    expect(after.phoneNumberVerified).toBe(false);
    expect(after.deletedAt).toBeInstanceOf(Date);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.account.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.verification.count()).toBe(0);
    expect(
      await prisma.service.findUnique({ where: { id: service.id } }),
    ).not.toBeNull();
    const pay = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(pay.amount).toBe(100000);
  });

  it('el mismo teléfono puede registrarse de nuevo', async () => {
    const { user } = await seedClientWithPaidService('COMPLETED');
    await deleteAccount(user.id);
    const again = await prisma.user.create({
      data: { phoneNumber: phone, phoneNumberVerified: true },
    });
    expect(again.id).not.toBe(user.id);
  });

  it('borra ubicación, foto, placa y disponibilidad del operador', async () => {
    const user = await prisma.user.create({
      data: { phoneNumber: phone, role: 'OPERATOR' },
    });
    const op = await prisma.operatorProfile.create({
      data: {
        userId: user.id,
        truckType: 'plataforma',
        licensePlate: 'ABC123',
        photoUrl: 'https://x/p.png',
        available: true,
        lastLatitude: 10.39,
        lastLongitude: -75.48,
        lastSeenAt: new Date(),
        mpAccountId: 'mp-1',
      },
    });
    await deleteAccount(user.id);
    const after = await prisma.operatorProfile.findUniqueOrThrow({
      where: { id: op.id },
    });
    expect(after).toMatchObject({
      photoUrl: null,
      available: false,
      lastLatitude: null,
      lastLongitude: null,
      lastSeenAt: null,
      mpAccountId: null,
    });
    expect(after.licensePlate).not.toContain('ABC123');
  });

  it('con un servicio ACTIVE falla con 409 y no cambia nada', async () => {
    const { user } = await seedClientWithPaidService('ACTIVE');
    await expect(deleteAccount(user.id)).rejects.toBeInstanceOf(
      ActiveServiceError,
    );
    const after = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(after.phoneNumber).toBe(phone);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(1);
  });

  it('con un servicio por confirmar como cliente falla con 409 y no cambia nada (#231)', async () => {
    const { user, service } =
      await seedClientWithPaidService('AWAITING_PAYMENT');
    await expect(deleteAccount(user.id)).rejects.toBeInstanceOf(
      ActiveServiceError,
    );
    expect(
      await prisma.user.findUniqueOrThrow({ where: { id: user.id } }),
    ).toMatchObject({ phoneNumber: phone, deletedAt: null });
    expect(
      (await prisma.service.findUniqueOrThrow({ where: { id: service.id } }))
        .status,
    ).toBe('AWAITING_PAYMENT');
  });

  it('con un servicio por confirmar como operador falla con 409 y no cambia nada (#231)', async () => {
    const { service } = await seedClientWithPaidService('AWAITING_PAYMENT');
    const opUser = await prisma.user.create({
      data: { phoneNumber: '+573001239999', role: 'OPERATOR' },
    });
    const op = await prisma.operatorProfile.create({
      data: { userId: opUser.id, truckType: 'grua', licensePlate: 'ABC123' },
    });
    await prisma.service.update({
      where: { id: service.id },
      data: { assignedOperatorProfileId: op.id },
    });

    await expect(deleteAccount(opUser.id)).rejects.toBeInstanceOf(
      ActiveServiceError,
    );
    expect(
      await prisma.operatorProfile.findUniqueOrThrow({ where: { id: op.id } }),
    ).toMatchObject({ licensePlate: 'ABC123' });
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: opUser.id } }))
        .deletedAt,
    ).toBeNull();
  });

  it('cancela los servicios PENDING y QUOTED del cliente', async () => {
    const { user, client } = await seedClientWithPaidService('COMPLETED');
    const pending = await prisma.service.create({
      data: {
        clientProfileId: client.id,
        type: 'TRANSFER',
        status: 'PENDING',
        originLat: 10.39,
        originLng: -75.48,
        destLat: 10.4,
        destLng: -75.5,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    await deleteAccount(user.id);
    const s = await prisma.service.findUniqueOrThrow({
      where: { id: pending.id },
    });
    expect(s.status).toBe('CANCELLED');
  });

  const details = {
    originLat: 10.39,
    originLng: -75.48,
    originAddress: 'Calle 30 # 5-20',
    destLat: 10.4,
    destLng: -75.5,
    destAddress: 'Taller El Bosque',
    description: 'No enciende',
    photoUrl: 'https://x/carro.png',
  };
  const wiped = {
    originLat: 0,
    originLng: 0,
    originAddress: null,
    destLat: null,
    destLng: null,
    destAddress: null,
    description: null,
    photoUrl: null,
  };

  it('quita ubicaciones, descripción y foto de los servicios del cliente', async () => {
    const { user, service, payment } =
      await seedClientWithPaidService('COMPLETED');
    await prisma.service.update({ where: { id: service.id }, data: details });
    const pending = await prisma.service.create({
      data: {
        ...details,
        clientProfileId: service.clientProfileId,
        type: 'TRANSFER',
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 3600000),
      },
    });

    await deleteAccount(user.id);

    const rows = await prisma.service.findMany();
    const byId = new Map(rows.map((row) => [row.id, row]));
    expect(byId.get(service.id)).toMatchObject({
      ...wiped,
      status: 'COMPLETED',
    });
    expect(byId.get(pending.id)).toMatchObject({
      ...wiped,
      status: 'CANCELLED',
    });
    expect(
      await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }),
    ).toMatchObject({ amount: 100000, status: 'CONFIRMED' });
  });

  it('no toca el servicio de otro cliente que la persona atendió', async () => {
    const { service } = await seedClientWithPaidService('COMPLETED');
    const user = await prisma.user.create({
      data: { phoneNumber: '+573009990000', role: 'OPERATOR' },
    });
    const operator = await prisma.operatorProfile.create({
      data: {
        userId: user.id,
        truckType: 'plataforma',
        licensePlate: 'ABC123',
      },
    });
    await prisma.service.update({
      where: { id: service.id },
      data: { ...details, assignedOperatorProfileId: operator.id },
    });

    await deleteAccount(user.id);

    expect(
      await prisma.service.findUniqueOrThrow({ where: { id: service.id } }),
    ).toMatchObject(details);
  });

  it('no toca los servicios de una cuenta ya eliminada', async () => {
    const { user, service } = await seedClientWithPaidService('COMPLETED');
    await prisma.service.update({ where: { id: service.id }, data: details });
    await prisma.user.update({
      where: { id: user.id },
      data: { deletedAt: new Date() },
    });

    await deleteAccount(user.id);

    expect(
      await prisma.service.findUniqueOrThrow({ where: { id: service.id } }),
    ).toMatchObject(details);
  });
});
