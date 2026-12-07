import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma, resetDb, seedUser } from './helpers';

process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://destrabe:destrabe@localhost:5432/destrabe_db';

import { purgeExpiredAuthRecords } from '../../src/jobs/authCleanup.job';

// #25 — la limpieza borra solo Verification y Session caducadas, con BD real.

const HOUR = 3_600_000;

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

describe('purgeExpiredAuthRecords (BD real)', () => {
  it('borra lo caducado y conserva lo vigente', async () => {
    const userId = await seedUser('cleanup-user-000001');
    const past = new Date(Date.now() - HOUR);
    const future = new Date(Date.now() + HOUR);
    await prisma.verification.createMany({
      data: [
        { id: 'v-old', identifier: 'a', value: '1', expiresAt: past },
        { id: 'v-new', identifier: 'b', value: '2', expiresAt: future },
      ],
    });
    await prisma.session.createMany({
      data: [
        { id: 's-old', token: 't-old', userId, expiresAt: past },
        { id: 's-new', token: 't-new', userId, expiresAt: future },
      ],
    });

    const result = await purgeExpiredAuthRecords();

    expect(result).toEqual({ verifications: 1, sessions: 1 });
    expect((await prisma.verification.findMany()).map((v) => v.id)).toEqual([
      'v-new',
    ]);
    expect((await prisma.session.findMany()).map((s) => s.id)).toEqual([
      's-new',
    ]);
  });
});
