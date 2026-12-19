import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import * as evidencia from '../../../scripts/evidencia.mjs';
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

describe('evidencia con base', () => {
  let carpeta: string;

  beforeEach(() => {
    carpeta = mkdtempSync(join(tmpdir(), 'evidencia-db-'));
  });

  afterEach(async () => {
    rmSync(carpeta, { recursive: true, force: true });
    await verificar.apagar({ raiz }).catch(() => undefined);
  });

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it('entra con el OTP de prueba, guarda las llamadas sin token y consulta lo sembrado', async () => {
    const puerto = await puertoLibre();
    const { url } = await verificar.levantar({
      raiz,
      puerto,
      databaseUrl: process.env.DATABASE_URL,
    });

    const ev = evidencia.crearEvidencia({ url, carpeta, raiz });
    await ev.entrar('+573000000001');
    const yo = await ev.llamar('GET', '/api/me');
    expect(yo.status).toBe(200);

    const ruta = await evidencia.consultar({
      sql: `select "phoneNumber", role from "User" where "phoneNumber" = '+573000000001'`,
      nombre: 'cliente-sembrado',
      carpeta,
      databaseUrl: process.env.DATABASE_URL,
    });
    const consulta = readFileSync(ruta, 'utf8');
    expect(consulta).toContain('+573000000001');
    expect(consulta).toContain('CLIENT');

    const archivos = readdirSync(carpeta);
    expect(archivos).toContain('03-GET-api-me.txt');
    for (const archivo of archivos) {
      expect(readFileSync(join(carpeta, archivo), 'utf8')).not.toMatch(
        /bearer |eyJ|authorization|cookie|password/i,
      );
    }
  }, 180_000);

  it('rechaza escribir aunque la consulta lo intente', async () => {
    await expect(
      evidencia.consultar({
        sql: 'delete from "User"',
        nombre: 'borrar',
        carpeta,
        databaseUrl: process.env.DATABASE_URL,
      }),
    ).rejects.toThrow(/solo lectura/i);
  });
});
