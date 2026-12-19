import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PUERTO_API = 3301;
export const PUERTO_WEB = 3302;
export const DATABASE_URL_LOCAL =
  'postgresql://destrabe:destrabe@localhost:5432/destrabe_db';
export const TELEFONOS_PRUEBA = ['+573000000001', '+573000000002'];
export const CODIGO_PRUEBA = '123456';

const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1']);
const ESPERA_ARRANQUE_MS = 90_000;
const ESPERA_APAGADO_MS = 10_000;

export class ErrorVerificar extends Error {}

export function hostEsLocal(url) {
  try {
    return HOSTS_LOCALES.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function armarEntorno({ puerto, databaseUrl }, origen = process.env) {
  const env = {
    NODE_ENV: 'development',
    PORT: String(puerto),
    DATABASE_URL: databaseUrl,
    BETTER_AUTH_SECRET: 'verificar-local-solo-desarrollo-0123456789',
    BETTER_AUTH_URL: `http://localhost:${puerto}`,
    CORS_ORIGIN: `http://localhost:${PUERTO_WEB}`,
    PAYMENT_GATEWAY: 'stub',
    PAYMENT_WEBHOOK_TOKEN: 'verificar-local-webhook',
    OTP_TEST_NUMBERS: TELEFONOS_PRUEBA.join(','),
    OTP_TEST_CODE: CODIGO_PRUEBA,
  };
  for (const nombre of ['PATH', 'HOME', 'TMPDIR', 'LANG']) {
    if (origen[nombre] !== undefined) env[nombre] = origen[nombre];
  }
  return env;
}

function lineaQueEscucha(salida, puerto) {
  const fin = new RegExp(`:${puerto}$`);
  return salida
    .split('\n')
    .find((l) => fin.test(l.trim().split(/\s+/)[3] ?? ''));
}

export function pidEnPuerto(salida, puerto) {
  const linea = lineaQueEscucha(salida, puerto);
  const pid = linea?.match(/pid=(\d+)/)?.[1];
  return pid === undefined ? null : Number(pid);
}

function leerProc(pid, archivo) {
  try {
    return readFileSync(`/proc/${pid}/${archivo}`, 'utf8')
      .replaceAll('\0', ' ')
      .trim();
  } catch {
    return null;
  }
}

function carpetaDe(pid) {
  try {
    return readlinkSync(`/proc/${pid}/cwd`);
  } catch {
    return null;
  }
}

function escuchas() {
  return execFileSync('ss', ['-ltnpH'], { encoding: 'utf8' });
}

function exigirPuertoLibre(puerto) {
  const salida = escuchas();
  const linea = lineaQueEscucha(salida, puerto);
  if (linea === undefined) return;
  const pid = pidEnPuerto(salida, puerto);
  if (pid === null) {
    throw new ErrorVerificar(
      `El puerto ${puerto} está ocupado por un proceso que no se puede identificar (de otro usuario). No se toca.`,
    );
  }
  const comando = leerProc(pid, 'cmdline') ?? 'desconocido';
  const carpeta = carpetaDe(pid) ?? 'desconocida';
  throw new ErrorVerificar(
    `El puerto ${puerto} está ocupado por el proceso ${pid} (${comando}), carpeta de trabajo ${carpeta}. No se toca: apágalo desde su worktree.`,
  );
}

function rutaEstado(raiz) {
  return join(raiz, '.verificar', 'estado.json');
}

function leerEstado(raiz) {
  try {
    return JSON.parse(readFileSync(rutaEstado(raiz), 'utf8'));
  } catch {
    return null;
  }
}

function miembrosDelGrupo(pgid) {
  const salida = execFileSync('ps', ['-eo', 'pid=,pgid=,stat='], {
    encoding: 'utf8',
  });
  return salida
    .split('\n')
    .map((l) => l.trim().split(/\s+/))
    .filter(([, g, s]) => Number(g) === pgid && s && !s.startsWith('Z'))
    .map(([p]) => Number(p));
}

const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function esperarSinMiembros(pgid, limiteMs) {
  const fin = Date.now() + limiteMs;
  while (Date.now() < fin) {
    if (miembrosDelGrupo(pgid).length === 0) return true;
    await dormir(150);
  }
  return miembrosDelGrupo(pgid).length === 0;
}

function ejecutar(raiz, comando, args, env) {
  const r = spawnSync(comando, args, {
    cwd: raiz,
    env,
    encoding: 'utf8',
  });
  return r;
}

function ejecutarOFallar(raiz, comando, args, env, titulo) {
  const r = ejecutar(raiz, comando, args, env);
  if (r.status !== 0) {
    throw new ErrorVerificar(
      `${titulo} falló:\n${(r.stderr || r.stdout || '').trim().slice(-1500)}`,
    );
  }
}

async function migrarConReintentos(raiz, env) {
  const fin = Date.now() + 60_000;
  let ultimo = '';
  while (Date.now() < fin) {
    const r = ejecutar(
      raiz,
      join(raiz, 'node_modules/.bin/prisma'),
      ['migrate', 'deploy', '--config=prisma.config.ts'],
      env,
    );
    if (r.status === 0) return;
    ultimo = (r.stderr || r.stdout || '').trim().slice(-1500);
    await dormir(2000);
  }
  throw new ErrorVerificar(`Las migraciones fallaron:\n${ultimo}`);
}

function lanzar(raiz, comando, args, env, nombre) {
  const carpetaLog = join(raiz, '.verificar');
  mkdirSync(carpetaLog, { recursive: true });
  const rutaLog = join(carpetaLog, `${nombre}.log`);
  const fd = openSync(rutaLog, 'w');
  const hijo = spawn(comando, args, {
    cwd: raiz,
    env,
    detached: true,
    stdio: ['ignore', fd, fd],
  });
  closeSync(fd);
  hijo.unref();
  return { hijo, pid: hijo.pid, rutaLog };
}

async function esperarRespuesta(url, hijo, rutaLog) {
  let salio = false;
  hijo.once('exit', () => {
    salio = true;
  });
  const fin = Date.now() + ESPERA_ARRANQUE_MS;
  while (Date.now() < fin) {
    if (salio) break;
    try {
      const r = await fetch(url);
      if (r.status === 200) return;
    } catch {
      await dormir(300);
      continue;
    }
    await dormir(300);
  }
  let cola = '';
  try {
    cola = readFileSync(rutaLog, 'utf8').slice(-1500);
  } catch {
    cola = '';
  }
  throw new ErrorVerificar(
    `${url} no respondió 200${salio ? ' (el proceso terminó)' : ' a tiempo'}:\n${cola}`,
  );
}

async function terminarGrupo(pid) {
  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    return;
  }
  if (await esperarSinMiembros(pid, ESPERA_APAGADO_MS)) return;
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    return;
  }
  await esperarSinMiembros(pid, ESPERA_APAGADO_MS);
}

export async function levantar({
  raiz,
  puerto = PUERTO_API,
  databaseUrl,
  sinBase = false,
  web = false,
}) {
  if (web && !existsSync(join(raiz, 'frontend', 'package.json'))) {
    throw new ErrorVerificar(
      'No hay frontend web: el workspace frontend no tiene package.json.',
    );
  }
  const urlBase = databaseUrl ?? DATABASE_URL_LOCAL;
  if (!hostEsLocal(urlBase)) {
    throw new ErrorVerificar(
      'La base de datos debe ser local (localhost o 127.0.0.1). No se toca nada más.',
    );
  }
  const previo = leerEstado(raiz);
  if (previo && miembrosDelGrupo(previo.pid).length > 0) {
    throw new ErrorVerificar(
      `Este worktree ya tiene la API levantada (PID ${previo.pid}). Apágala con npm run verificar:apagar.`,
    );
  }
  rmSync(rutaEstado(raiz), { force: true });
  exigirPuertoLibre(puerto);
  if (web) exigirPuertoLibre(PUERTO_WEB);

  const env = armarEntorno({ puerto, databaseUrl: urlBase });
  const bin = (nombre) => join(raiz, 'node_modules/.bin', nombre);

  if (!existsSync(join(raiz, 'shared', 'dist'))) {
    ejecutarOFallar(
      raiz,
      'npm',
      ['run', 'build', '-w', '@destrabe/shared'],
      env,
      'Compilar @destrabe/shared',
    );
  }
  ejecutarOFallar(
    raiz,
    bin('prisma'),
    ['generate', '--schema=backend/prisma/schema.prisma'],
    env,
    'prisma generate',
  );

  if (!sinBase) {
    if (databaseUrl === undefined) {
      ejecutarOFallar(
        raiz,
        'npm',
        ['run', 'db:up'],
        { ...process.env },
        'npm run db:up',
      );
    }
    await migrarConReintentos(raiz, env);
    ejecutarOFallar(
      raiz,
      bin('tsx'),
      ['backend/src/scripts/seedDev.ts'],
      env,
      'La semilla de desarrollo',
    );
  }

  const api = lanzar(raiz, bin('tsx'), ['backend/src/server.ts'], env, 'api');
  const procesos = [{ nombre: 'api', pid: api.pid }];
  const url = `http://localhost:${puerto}`;
  mkdirSync(join(raiz, '.verificar'), { recursive: true });
  const guardar = () =>
    writeFileSync(
      rutaEstado(raiz),
      JSON.stringify({ pid: api.pid, puerto, url, procesos }, null, 2),
    );
  guardar();

  try {
    await esperarRespuesta(
      `${url}${sinBase ? '/health/live' : '/health'}`,
      api.hijo,
      api.rutaLog,
    );
    if (web) {
      const sitio = lanzar(
        raiz,
        'npm',
        ['run', 'dev', '-w', 'frontend'],
        { ...env, PORT: String(PUERTO_WEB), API_URL: url },
        'web',
      );
      procesos.push({ nombre: 'web', pid: sitio.pid });
      guardar();
    }
  } catch (error) {
    await apagar({ raiz });
    throw error;
  }

  return {
    pid: api.pid,
    url,
    procesos,
    web: web ? `http://localhost:${PUERTO_WEB}` : null,
  };
}

export async function apagar({ raiz }) {
  const estado = leerEstado(raiz);
  if (!estado) return { apagado: false };
  for (const { pid } of estado.procesos ?? [{ pid: estado.pid }]) {
    if (carpetaDe(pid) === raiz || miembrosDelGrupo(pid).length > 0) {
      await terminarGrupo(pid);
    }
  }
  rmSync(rutaEstado(raiz), { force: true });
  return { apagado: true };
}

export function raizDelWorktree() {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..');
}

export async function main(argv, raiz = raizDelWorktree()) {
  const [primero] = argv;
  try {
    if (primero === 'apagar') {
      const { apagado } = await apagar({ raiz });
      console.log(
        apagado
          ? 'API apagada: no queda ningún proceso de este worktree.'
          : 'No hay nada levantado en este worktree.',
      );
      return 0;
    }
    const banderas = new Set(argv);
    const r = await levantar({
      raiz,
      databaseUrl: process.env.VERIFICAR_DATABASE_URL,
      puerto: Number(process.env.VERIFICAR_PUERTO ?? PUERTO_API),
      sinBase: banderas.has('--sin-base'),
      web: banderas.has('--web'),
    });
    console.log(`API lista en ${r.url}`);
    console.log(`PID: ${r.pid}`);
    if (r.web) console.log(`Frontend web en ${r.web}`);
    if (!banderas.has('--sin-base')) {
      console.log(
        `Usuarios de prueba: ${TELEFONOS_PRUEBA.join(', ')} (código ${CODIGO_PRUEBA})`,
      );
    }
    console.log('Para apagar: npm run verificar:apagar');
    return 0;
  } catch (error) {
    if (error instanceof ErrorVerificar) {
      console.error(error.message);
      return 1;
    }
    throw error;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.argv.slice(2));
}
