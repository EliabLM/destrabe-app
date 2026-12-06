import { prisma } from '../lib/prisma';

export class ActiveServiceError extends Error {
  readonly status = 409;
  readonly code = 'ACTIVE_SERVICE';
  constructor() {
    super(
      'Tienes un servicio activo; termínalo o cancélalo antes de eliminar tu cuenta',
    );
  }
}

/**
 * Borrado de cuenta (DCC-14): anonimiza en lugar de borrar, porque servicios,
 * cotizaciones y pagos se conservan (`onDelete: Restrict`, DCC-08).
 *
 * Todo en una transacción: o queda anonimizado entero o no cambia nada. Con un
 * servicio ACTIVE (como cliente u operador asignado) falla con 409. Es
 * idempotente: una cuenta ya anonimizada no hace nada.
 */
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
