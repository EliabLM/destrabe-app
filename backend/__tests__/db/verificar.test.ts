import { execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import * as verificar from '../../../scripts/verificar.mjs';
import { prisma, resetDb } from './helpers';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

function puertoLibre(): Promise<number> {
  return new Promise((ok, fallo) => {
    const s = createServer();
    s.once('error', fallo);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as { port: number };
      s.close(() => ok(port));
    });
  });
}

function vivos(pgid: number): number[] {
  const salida = execFileSync('ps', ['-eo', 'pid=,pgid=,stat='], {
    encoding: 'utf8',
  });
  return salida
    .split('\n')
    .map((l) => l.trim().split(/\s+/))
    .filter(
      ([, g, estado]) =>
        Number(g) === pgid && estado && !estado.startsWith('Z'),
    )
    .map(([p]) => Number(p));
}

describe('verificar con base', () => {
  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  afterEach(async () => {
    await verificar.apagar({ raiz }).catch(() => undefined);
  });

  it('migra, siembra, responde /health 200 y apaga sin procesos vivos', async () => {
    const puerto = await puertoLibre();
    const { pid, url } = await verificar.levantar({
      raiz,
      puerto,
      databaseUrl: process.env.DATABASE_URL,
    });

    expect((await fetch(`${url}/health`)).status).toBe(200);
    const sembrados = await prisma.user.findMany({
      where: { phoneNumber: { in: ['+573000000001', '+573000000002'] } },
      select: { role: true },
    });
    expect(sembrados.map((u) => u.role).sort()).toEqual(['CLIENT', 'OPERATOR']);

    await verificar.apagar({ raiz });

    expect(vivos(pid)).toEqual([]);
    await expect(fetch(`${url}/health`)).rejects.toThrow();
  }, 180_000);

  it('la semilla se puede repetir', async () => {
    const puerto = await puertoLibre();
    for (let i = 0; i < 2; i++) {
      await verificar.levantar({
        raiz,
        puerto,
        databaseUrl: process.env.DATABASE_URL,
      });
      await verificar.apagar({ raiz });
    }
    const n = await prisma.user.count({
      where: { phoneNumber: { in: ['+573000000001', '+573000000002'] } },
    });
    expect(n).toBe(2);
  }, 240_000);
});
