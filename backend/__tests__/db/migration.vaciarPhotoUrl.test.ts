import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma, resetDb, seedUser } from './helpers';

const MIGRATION = join(
  __dirname,
  '../../prisma/migrations/20261231170000_vaciar_photo_url/migration.sql',
);

const LINK = 'https://example.com/foto.jpg';

async function runMigration() {
  const sql = readFileSync(MIGRATION, 'utf8');
  const statements = sql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => /^(UPDATE|ALTER|DROP|DELETE)/i.test(s));
  expect(statements).toHaveLength(2);
  for (const s of statements) {
    expect(s).toMatch(/^UPDATE/);
    await prisma.$executeRawUnsafe(s);
  }
}

beforeAll(async () => {
  await resetDb();
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

describe('Migración que vacía los enlaces de fotos anteriores (#297)', () => {
  it('deja en NULL los enlaces y no toca el resto', async () => {
    await seedUser('vp-client');
    await seedUser('vp-op');
    await seedUser('vp-op2');
    const client = await prisma.clientProfile.create({
      data: { userId: 'vp-client' },
    });
    const op = await prisma.operatorProfile.create({
      data: {
        userId: 'vp-op',
        truckType: 'Grua',
        licensePlate: 'ABC123',
        photoUrl: LINK,
        photoKey: 'operators/vp-op/foto.jpg',
        available: true,
        rating: 4.5,
      },
    });
    const opSin = await prisma.operatorProfile.create({
      data: { userId: 'vp-op2', truckType: 'Grua', licensePlate: 'XYZ987' },
    });
    const expiresAt = new Date(Date.now() + 60_000);
    const base = {
      clientProfileId: client.id,
      type: 'BREAKDOWN' as const,
      originLat: 4.65,
      originLng: -74.1,
      expiresAt,
    };
    await prisma.service.create({
      data: {
        ...base,
        id: 'vp-con',
        description: 'No enciende',
        photoUrl: LINK,
      },
    });
    await prisma.service.create({
      data: { ...base, id: 'vp-sin', description: 'Pinchazo' },
    });

    const antes = {
      services: await prisma.service.findMany({ orderBy: { id: 'asc' } }),
      ops: await prisma.operatorProfile.findMany({ orderBy: { id: 'asc' } }),
    };

    await runMigration();

    const despues = {
      services: await prisma.service.findMany({ orderBy: { id: 'asc' } }),
      ops: await prisma.operatorProfile.findMany({ orderBy: { id: 'asc' } }),
    };
    expect(despues.services.map((s) => s.photoUrl)).toEqual([null, null]);
    expect(despues.ops.map((o) => o.photoUrl)).toEqual([null, null]);
    expect(despues.services).toEqual(
      antes.services.map((s) => ({ ...s, photoUrl: null })),
    );
    expect(despues.ops).toEqual(
      antes.ops.map((o) => ({ ...o, photoUrl: null })),
    );
    const conservada = despues.ops.find((o) => o.id === op.id);
    expect(conservada).toMatchObject({
      photoKey: 'operators/vp-op/foto.jpg',
      available: true,
      rating: 4.5,
    });
    expect(despues.ops.find((o) => o.id === opSin.id)?.photoKey).toBeNull();
  });

  it('conserva las dos columnas', async () => {
    const cols = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.columns
      WHERE column_name = 'photoUrl' AND table_schema = current_schema()
      ORDER BY table_name`;
    expect(cols.map((c) => c.table_name)).toEqual([
      'OperatorProfile',
      'Service',
    ]);
  });
});
