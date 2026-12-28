import type { Prisma } from '@prisma/client';
import { ConflictError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { queueClientPhotos } from './photoCleanup';
import { owedRefundAmount, owedRefundWhere } from './refundCases';

export class ActiveServiceError extends ConflictError {
  constructor() {
    super(
      'Tiene un servicio activo o por confirmar; termínelo o cancélelo antes de eliminar su cuenta',
      'ACTIVE_SERVICE',
    );
  }
}

export class PendingRefundError extends ConflictError {
  constructor(amount: number) {
    super(
      'Tiene una devolución pendiente; podrá eliminar su cuenta cuando esté hecha',
      'PENDING_REFUND',
      { amount },
    );
  }
}

export async function lockActiveAccount(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  const [account] = await tx.$queryRaw<{ deletedAt: Date | null }[]>`
    SELECT "deletedAt" FROM "User" WHERE id = ${userId} FOR SHARE`;
  if (account?.deletedAt) {
    throw new ConflictError('La cuenta ya se eliminó');
  }
}

export async function lockQuoteAccounts(
  tx: Prisma.TransactionClient,
  clientUserId: string,
  operatorProfileId: string,
): Promise<void> {
  const accounts = await tx.$queryRaw<{ deletedAt: Date | null }[]>`
    SELECT "deletedAt" FROM "User"
    WHERE id = ${clientUserId}
      OR id = (SELECT "userId" FROM "OperatorProfile" WHERE id = ${operatorProfileId})
    ORDER BY id FOR SHARE`;
  if (accounts.some((account) => account.deletedAt)) {
    throw new ConflictError('La cuenta ya se eliminó');
  }
}

export async function deleteAccount(userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) return;

    const client = await tx.clientProfile.findUnique({ where: { userId } });
    const operator = await tx.operatorProfile.findUnique({
      where: { userId },
    });

    const active = await tx.service.count({
      where: {
        status: { in: ['AWAITING_PAYMENT', 'ACTIVE'] },
        OR: [
          ...(client ? [{ clientProfileId: client.id }] : []),
          ...(operator ? [{ assignedOperatorProfileId: operator.id }] : []),
        ],
      },
    });
    if (active > 0) throw new ActiveServiceError();

    if (client) {
      const owed = await tx.payment.count({
        where: { service: { clientProfileId: client.id }, ...owedRefundWhere },
      });
      if (owed > 0) {
        throw new PendingRefundError(await owedRefundAmount(tx, client.id));
      }

      await tx.service.updateMany({
        where: {
          clientProfileId: client.id,
          status: { in: ['PENDING', 'QUOTED'] },
        },
        data: { status: 'CANCELLED' },
      });
      await tx.service.updateMany({
        where: { clientProfileId: client.id, status: { not: 'ACTIVE' } },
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
          photoUrl: null,
        },
      });
      await queueClientPhotos(tx, client.id);
    }
    if (operator) {
      await tx.operatorProfile.update({
        where: { id: operator.id },
        data: {
          available: false,
          lastLatitude: null,
          lastLongitude: null,
          lastSeenAt: null,
          photoUrl: null,
          photoKey: null,
          mpAccountId: null,
          licensePlate: 'ELIMINADO',
        },
      });
      if (operator.photoKey) {
        await tx.photoDeletion.upsert({
          where: { key: operator.photoKey },
          create: { key: operator.photoKey },
          update: {},
        });
      }
    }

    await tx.session.deleteMany({ where: { userId } });
    await tx.account.deleteMany({ where: { userId } });
    if (user.phoneNumber) {
      await tx.verification.deleteMany({
        where: { identifier: `phone-number-otp-${user.phoneNumber}` },
      });
    }
    await tx.operatorInvitation.deleteMany({
      where: {
        OR: [
          { issuedByUserId: userId },
          { consumedByUserId: userId },
          ...(user.phoneNumber ? [{ phoneNumber: user.phoneNumber }] : []),
        ],
      },
    });
    await tx.user.update({
      where: { id: userId },
      data: {
        phoneNumber: null,
        name: null,
        email: null,
        image: null,
        phoneNumberVerified: false,
        deletedAt: new Date(),
      },
    });
  });
}
