import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma, resetDb, seedUser } from './helpers';

const MIGRATION = join(
  __dirname,
  '../../prisma/migrations/20261226120000_payment_due_at/migration.sql',
);

async function runBackfill() {
  const statements = readFileSync(MIGRATION, 'utf8')
    .split(';')
    .map((sql) => sql.trim())
    .filter((sql) => sql.startsWith('UPDATE'));
  expect(statements).toHaveLength(1);
  for (const sql of statements) await prisma.$executeRawUnsafe(sql);
}

beforeAll(async () => {
  await resetDb();
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

describe('Migración de la hora límite del pago (#233)', () => {
  it('da 10 minutos a los pagos abiertos por confirmar y no toca los demás', async () => {
    await seedUser('due-client');
    await seedUser('due-op');
    const client = await prisma.clientProfile.create({
      data: { userId: 'due-client' },
    });
    const operator = await prisma.operatorProfile.create({
      data: { userId: 'due-op', truckType: 'Grua', licensePlate: 'ABC123' },
    });

    async function seed(
      id: string,
      status: 'AWAITING_PAYMENT' | 'ACTIVE',
      payment: 'PENDING' | 'FAILED' | 'CONFIRMED',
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
          assignedOperatorProfileId: operator.id,
        },
      });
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

    await seed('s-pending', 'AWAITING_PAYMENT', 'PENDING');
    await seed('s-failed', 'AWAITING_PAYMENT', 'FAILED');
    await seed('s-paid', 'ACTIVE', 'CONFIRMED');

    const before = Date.now();
    await runBackfill();

    const payments = await prisma.payment.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, dueAt: true },
    });
    expect(payments.map((p) => [p.id, p.dueAt !== null])).toEqual([
      ['p-s-failed', true],
      ['p-s-paid', false],
      ['p-s-pending', true],
    ]);
    for (const p of payments.filter((p) => p.dueAt)) {
      expect(p.dueAt!.getTime()).toBeGreaterThanOrEqual(before + 9 * 60_000);
      expect(p.dueAt!.getTime()).toBeLessThanOrEqual(Date.now() + 11 * 60_000);
    }
    expect(await prisma.service.count()).toBe(3);
  });
});
