import { expect, vi } from 'vitest';
import { prisma } from './helpers';

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export async function holdRow(lock: (tx: Tx) => Promise<unknown>) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  let locked!: () => void;
  const isLocked = new Promise<void>((resolve) => (locked = resolve));
  const done = prisma.$transaction(
    async (tx) => {
      await lock(tx);
      locked();
      await released;
    },
    { timeout: 20000 },
  );
  await isLocked;
  return async () => {
    release();
    await done;
  };
}

async function blockedQueries() {
  const [row] = await prisma.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS count FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock'`;
  return row!.count;
}

export async function race<T>(
  first: () => Promise<T>,
  second: () => Promise<T>,
  release: () => Promise<void>,
) {
  let firstResponse: Promise<T>;
  let secondResponse: Promise<T>;
  try {
    firstResponse = first();
    await vi.waitFor(async () => expect(await blockedQueries()).toBe(1));
    let settled = false;
    secondResponse = second().finally(() => (settled = true));
    await vi.waitFor(async () =>
      expect(settled || (await blockedQueries()) === 2).toBe(true),
    );
  } finally {
    await release();
  }
  return Promise.all([firstResponse, secondResponse]);
}
