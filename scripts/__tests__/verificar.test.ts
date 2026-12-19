import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import * as verificar from '../verificar.mjs';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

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

async function responde(url: string): Promise<number | null> {
  try {
    return (await fetch(url)).status;
  } catch {
    return null;
  }
}

describe('hostEsLocal', () => {
  it.each([
    'postgresql://u:p@localhost:5432/db',
    'postgresql://u:p@127.0.0.1:5433/db?schema=public',
  ])('acepta %s', (url) => {
    expect(verificar.hostEsLocal(url)).toBe(true);
  });

  it.each([
    'postgresql://u:p@db.interna:5432/db',
    'postgresql://u:p@10.0.0.5:5432/db',
    'postgresql://u:p@localhost.evil.com:5432/db',
    'no es una url',
    '',
  ])('rechaza %s', (url) => {
    expect(verificar.hostEsLocal(url)).toBe(false);
  });
});

describe('armarEntorno', () => {
  const base = { puerto: 3301, databaseUrl: 'postgresql://d:d@localhost/db' };

  it('fija el puerto, la base y los códigos de prueba', () => {
    const env = verificar.armarEntorno(base, {});
    expect(env.PORT).toBe('3301');
    expect(env.DATABASE_URL).toBe(base.databaseUrl);
    expect(env.NODE_ENV).toBe('development');
    expect(env.BETTER_AUTH_URL).toBe('http://localhost:3301');
    expect(env.OTP_TEST_CODE).toBe('123456');
    expect(env.OTP_TEST_NUMBERS).toBe('+573000000001,+573000000002');
  });

  it('no hereda secretos ni configuración del entorno de origen', () => {
    const env = verificar.armarEntorno(base, {
      PATH: '/usr/bin',
      HOME: '/home/x',
      DATABASE_URL: 'postgresql://prod@db.prod/x',
      BETTER_AUTH_SECRET: 'secreto-de-produccion',
      MP_ACCESS_TOKEN: 'token',
      PLIVO_AUTH_TOKEN: 'token',
      OTP_LOG_NUMBERS: '+573111111111',
      NODE_ENV: 'production',
    });
    expect(env.PATH).toBe('/usr/bin');
    expect(env.HOME).toBe('/home/x');
    expect(env.DATABASE_URL).toBe(base.databaseUrl);
    expect(env.NODE_ENV).toBe('development');
    expect(env.BETTER_AUTH_SECRET).not.toContain('produccion');
    expect(env.MP_ACCESS_TOKEN).toBeUndefined();
    expect(env.PLIVO_AUTH_TOKEN).toBeUndefined();
    expect(env.OTP_LOG_NUMBERS).toBeUndefined();
  });
});

describe('pidEnPuerto', () => {
  const salida = [
    'State  Recv-Q Send-Q Local Address:Port Peer Address:Port Process',
    'LISTEN 0      511    127.0.0.1:3301     0.0.0.0:*     users:(("node",pid=4242,fd=20))',
    'LISTEN 0      511    0.0.0.0:33011      0.0.0.0:*     users:(("node",pid=999,fd=20))',
    'LISTEN 0      511    [::]:3302          [::]:*        users:(("node",pid=777,fd=20))',
  ].join('\n');

  it('lee el PID que escucha en el puerto exacto', () => {
    expect(verificar.pidEnPuerto(salida, 3301)).toBe(4242);
    expect(verificar.pidEnPuerto(salida, 3302)).toBe(777);
  });

  it('devuelve null si nadie escucha', () => {
    expect(verificar.pidEnPuerto(salida, 3303)).toBeNull();
  });
});

describe('levantar y apagar sin base', () => {
  const abiertos: number[] = [];
  const hijos: ChildProcess[] = [];

  afterEach(async () => {
    for (const h of hijos.splice(0)) h.kill('SIGKILL');
    for (const pid of abiertos.splice(0)) {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        continue;
      }
    }
    await verificar.apagar({ raiz }).catch(() => undefined);
  });

  it('levanta, responde en el puerto, apaga y no deja procesos vivos', async () => {
    const puerto = await puertoLibre();
    const { pid, url } = await verificar.levantar({
      raiz,
      puerto,
      sinBase: true,
    });
    abiertos.push(pid);

    expect(url).toBe(`http://localhost:${puerto}`);
    expect(await responde(`${url}/health/live`)).toBe(200);
    expect(vivos(pid).length).toBeGreaterThan(0);

    const { apagado } = await verificar.apagar({ raiz });

    expect(apagado).toBe(true);
    expect(vivos(pid)).toEqual([]);
    expect(await responde(`${url}/health/live`)).toBeNull();
  }, 60_000);

  it('apagar sin nada levantado lo dice y termina bien', async () => {
    const { apagado } = await verificar.apagar({ raiz });
    expect(apagado).toBe(false);
  });

  it('con el puerto ocupado dice quién lo tiene y no lo mata', async () => {
    const puerto = await puertoLibre();
    const ajeno = spawn(
      process.execPath,
      [
        '-e',
        `require('net').createServer().listen(${puerto},'127.0.0.1',()=>console.log('listo'));setInterval(()=>{},1000)`,
      ],
      { stdio: ['ignore', 'pipe', 'ignore'], cwd: '/tmp' },
    );
    hijos.push(ajeno);
    await new Promise((ok) => ajeno.stdout!.once('data', ok));

    const error = await verificar
      .levantar({ raiz, puerto, sinBase: true })
      .then(
        () => null,
        (e: Error) => e,
      );

    expect(error).not.toBeNull();
    expect(error!.message).toContain(String(ajeno.pid));
    expect(error!.message).toContain('/tmp');
    expect(() => process.kill(ajeno.pid!, 0)).not.toThrow();
  }, 60_000);

  it('rechaza una base que no es local sin arrancar nada', async () => {
    const puerto = await puertoLibre();
    await expect(
      verificar.levantar({
        raiz,
        puerto,
        databaseUrl: 'postgresql://u:p@db.interna:5432/db',
      }),
    ).rejects.toThrow(/local/);
    expect(await responde(`http://localhost:${puerto}/health/live`)).toBeNull();
  });

  it('--web falla si el workspace frontend no tiene package.json', async () => {
    const puerto = await puertoLibre();
    await expect(
      verificar.levantar({ raiz, puerto, sinBase: true, web: true }),
    ).rejects.toThrow(/frontend/);
  });
});
