import { ConflictError } from '../lib/errors';
import { prisma } from '../lib/prisma';

export class ActiveServiceError extends ConflictError {
  constructor() {
    super(
      'Tiene un servicio activo; termínelo o cancélelo antes de eliminar su cuenta',
      'ACTIVE_SERVICE',
    );
  }
}

export async function deleteAccount(userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) return;

    const client = await tx.clientProfile.findUnique({ where: { userId } });
    const operator = await tx.operatorProfile.findUnique({
      where: { userId },
    });

    const active = await tx.service.count({
      where: {
        status: 'ACTIVE',
        OR: [
          ...(client ? [{ clientProfileId: client.id }] : []),
          ...(operator ? [{ assignedOperatorProfileId: operator.id }] : []),
        ],
      },
    });
    if (active > 0) throw new ActiveServiceError();

    if (client) {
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
          description: null,
          photoUrl: null,
        },
      });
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
          mpAccountId: null,
          licensePlate: 'ELIMINADO',
        },
      });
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
