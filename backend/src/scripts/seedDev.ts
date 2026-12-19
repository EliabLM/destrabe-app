import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const CLIENTE = '+573000000001';
const OPERADOR = '+573000000002';

function hostLocal(url: string): boolean {
  try {
    return ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

async function main() {
  const url = process.env.DATABASE_URL ?? '';
  if (!hostLocal(url)) {
    throw new Error(
      'La semilla de desarrollo solo corre contra una base local',
    );
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url }),
  });
  try {
    const cliente = await prisma.user.upsert({
      where: { phoneNumber: CLIENTE },
      update: {},
      create: {
        name: 'Cliente de prueba',
        phoneNumber: CLIENTE,
        phoneNumberVerified: true,
        role: 'CLIENT',
      },
    });
    const perfil = await prisma.clientProfile.upsert({
      where: { userId: cliente.id },
      update: {},
      create: { userId: cliente.id },
    });
    const operador = await prisma.user.upsert({
      where: { phoneNumber: OPERADOR },
      update: {},
      create: {
        name: 'Operador de prueba',
        phoneNumber: OPERADOR,
        phoneNumberVerified: true,
        role: 'OPERATOR',
      },
    });
    await prisma.operatorProfile.upsert({
      where: { userId: operador.id },
      update: { available: true },
      create: {
        userId: operador.id,
        truckType: 'plataforma',
        licensePlate: 'ABC123',
        available: true,
        lastLatitude: 4.65,
        lastLongitude: -74.1,
        lastSeenAt: new Date(),
      },
    });
    const abiertos = await prisma.service.count({
      where: { clientProfileId: perfil.id, status: 'PENDING' },
    });
    if (abiertos === 0) {
      await prisma.service.create({
        data: {
          clientProfileId: perfil.id,
          type: 'BREAKDOWN',
          status: 'PENDING',
          description: 'Solicitud de prueba',
          originLat: 4.65,
          originLng: -74.1,
          originAddress: 'Bogotá, centro',
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
