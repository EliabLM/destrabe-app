import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma, resetDb, seedUser } from './helpers';

const MIGRATION = join(
  __dirname,
  '../../prisma/migrations/20261225120100_unpaid_active_to_awaiting_payment/migration.sql',
);

async function runMigration() {
  const statements = readFileSync(MIGRATION, 'utf8')
    .split(';')
    .map((sql) => sql.trim())
    .filter(Boolean);
  for (const sql of statements) await prisma.$executeRawUnsafe(sql);
}

beforeAll(async () => {
  await resetDb();
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

describe('Migración del servicio por confirmar (#231)', () => {
  it('el enum suma AWAITING_PAYMENT entre QUOTED y ACTIVE', async () => {
    const values = await prisma.$queryRaw<{ value: string }[]>`
      SELECT e.enumlabel AS value FROM pg_enum e
      JOIN pg_type t ON t.oid = e.enumtypid
      WHERE t.typname = 'ServiceStatus'
      ORDER BY e.enumsortorder`;
    expect(values.map((v) => v.value)).toEqual([
      'PENDING',
      'QUOTED',
      'AWAITING_PAYMENT',
      'ACTIVE',
      'COMPLETED',
      'CANCELLED',
    ]);
  });

  it('pasa a por confirmar los ACTIVE sin pago confirmado y no borra nada', async () => {
    await seedUser('mig-client');
    await seedUser('mig-op');
    const client = await prisma.clientProfile.create({
      data: { userId: 'mig-client' },
    });
    const operator = await prisma.operatorProfile.create({
      data: { userId: 'mig-op', truckType: 'Grua', licensePlate: 'ABC123' },
    });

    async function seed(
      id: string,
      status: 'ACTIVE' | 'COMPLETED' | 'QUOTED',
      payment: 'PENDING' | 'FAILED' | 'CONFIRMED' | null,
    ) {
      await prisma.service.create({
        data: {
          id,
          clientProfileId: client.id,
          type: 'BREAKDOWN',
          status,
          originLat: 4.65,
          originLng: -74.1,
          expiresAt: new Date(Date.now() + 60_000),
          assignedOperatorProfileId: status === 'QUOTED' ? null : operator.id,
        },
      });
      if (status !== 'QUOTED') {
        await prisma.quote.create({
          data: {
            id: `q-${id}`,
            serviceId: id,
            operatorProfileId: operator.id,
            amount: 200000,
          },
        });
        await prisma.service.update({
          where: { id },
          data: { acceptedQuoteId: `q-${id}` },
        });
      }
      if (payment) {
        await prisma.payment.create({
          data: {
            id: `p-${id}`,
            serviceId: id,
            amount: 200000,
            commission: 20000,
            operatorAmount: 180000,
            status: payment,
          },
        });
      }
    }

    await seed('s-pending', 'ACTIVE', 'PENDING');
    await seed('s-failed', 'ACTIVE', 'FAILED');
    await seed('s-none', 'ACTIVE', null);
    await seed('s-paid', 'ACTIVE', 'CONFIRMED');
    await seed('s-done', 'COMPLETED', 'CONFIRMED');
    await seed('s-open', 'QUOTED', null);

    await runMigration();

    const services = await prisma.service.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        status: true,
        acceptedQuoteId: true,
        assignedOperatorProfileId: true,
      },
    });
    expect(services).toEqual([
      {
        id: 's-done',
        status: 'COMPLETED',
        acceptedQuoteId: 'q-s-done',
        assignedOperatorProfileId: operator.id,
      },
      {
        id: 's-failed',
        status: 'AWAITING_PAYMENT',
        acceptedQuoteId: 'q-s-failed',
        assignedOperatorProfileId: operator.id,
      },
      {
        id: 's-none',
        status: 'AWAITING_PAYMENT',
        acceptedQuoteId: 'q-s-none',
        assignedOperatorProfileId: operator.id,
      },
      {
        id: 's-open',
        status: 'QUOTED',
        acceptedQuoteId: null,
        assignedOperatorProfileId: null,
      },
      {
        id: 's-paid',
        status: 'ACTIVE',
        acceptedQuoteId: 'q-s-paid',
        assignedOperatorProfileId: operator.id,
      },
      {
        id: 's-pending',
        status: 'AWAITING_PAYMENT',
        acceptedQuoteId: 'q-s-pending',
        assignedOperatorProfileId: operator.id,
      },
    ]);
    expect(
      await prisma.payment.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, status: true, amount: true, commission: true },
      }),
    ).toEqual([
      {
        id: 'p-s-done',
        status: 'CONFIRMED',
        amount: 200000,
        commission: 20000,
      },
      { id: 'p-s-failed', status: 'FAILED', amount: 200000, commission: 20000 },
      {
        id: 'p-s-paid',
        status: 'CONFIRMED',
        amount: 200000,
        commission: 20000,
      },
      {
        id: 'p-s-pending',
        status: 'PENDING',
        amount: 200000,
        commission: 20000,
      },
    ]);
    expect(await prisma.quote.count()).toBe(5);
  });
});
