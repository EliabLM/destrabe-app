import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  CODIGO_PRUEBA,
  DATABASE_URL_LOCAL,
  ErrorVerificar,
  PUERTO_API,
  apagar,
  hostEsLocal,
  levantar,
  raizDelWorktree,
} from './verificar.mjs';

export class ErrorEvidencia extends Error {}

export const CARPETA_EVIDENCIA = '.verificar/evidencia';
export const TAMANOS = [
  { nombre: 'laptop', ancho: 1366, alto: 768 },
  { nombre: 'celular', ancho: 390, alto: 844 },
];

const TAPADO = '[TAPADO]';
const CLAVES_CON_VALOR_TAPADO =
  /^(token|accesstoken|refreshtoken|idtoken|code)$/i;
const CLAVES_SENSIBLES =
  /password|passwd|secret|cookie|authorization|apikey|api_key/i;
const PATRONES_EN_TEXTO = [
  /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /eyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]+\.?[A-Za-z0-9_-]*/g,
];

export function tapar(valor, { codigo = true } = {}) {
  if (typeof valor === 'string') {
    return PATRONES_EN_TEXTO.reduce((t, p) => t.replace(p, TAPADO), valor);
  }
  if (Array.isArray(valor)) return valor.map((v) => tapar(v, { codigo }));
  if (valor !== null && typeof valor === 'object') {
    const salida = {};
    for (const [clave, v] of Object.entries(valor)) {
      if (CLAVES_SENSIBLES.test(clave)) salida['campo-tapado'] = TAPADO;
      else if (
        CLAVES_CON_VALOR_TAPADO.test(clave) &&
        (codigo || clave.toLowerCase() !== 'code')
      )
        salida[clave] = TAPADO;
      else salida[clave] = tapar(v, { codigo });
    }
    return salida;
  }
  return valor;
}

function limpiar(texto) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function nombreCaptura(pantalla, tamano) {
  const { nombre, ancho } = TAMANOS.find((t) => t.nombre === tamano);
  return `${limpiar(pantalla)}-${nombre}-${ancho}.png`;
}

export function nombreLlamada(numero, metodo, ruta) {
  const n = String(numero).padStart(2, '0');
  return `${n}-${metodo.toUpperCase()}-${limpiar(ruta)}.txt`;
}

function leerTerminos(raiz) {
  const fuente = readFileSync(join(raiz, 'shared/src/legal.ts'), 'utf8');
  return fuente.match(/TERMS_VERSION\s*=\s*'([^']+)'/)?.[1];
}

function formatear(valor, opciones) {
  if (valor === undefined) return '(sin cuerpo)';
  if (typeof valor === 'string') return tapar(valor, opciones);
  return JSON.stringify(tapar(valor, opciones), null, 2);
}

function interpretar(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return texto;
  }
}

export function crearEvidencia({
  url,
  carpeta,
  fetch: pedir = globalThis.fetch,
  terminos,
  codigo = '123456',
  raiz,
}) {
  let numero = 0;
  let token = null;
  mkdirSync(carpeta, { recursive: true });

  async function llamar(metodo, ruta, cuerpo) {
    const cabeceras = { 'content-type': 'application/json' };
    if (token) cabeceras.authorization = `Bearer ${token}`;
    const respuesta = await pedir(`${url}${ruta}`, {
      method: metodo.toUpperCase(),
      headers: cabeceras,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    const texto = await respuesta.text();
    numero += 1;
    const lineas = [
      `${metodo.toUpperCase()} ${ruta}`,
      `Estado: ${respuesta.status}`,
      `Enviado: ${formatear(cuerpo)}`,
      `Recibido: ${formatear(texto === '' ? undefined : interpretar(texto), {
        codigo: false,
      })}`,
    ];
    writeFileSync(
      join(carpeta, nombreLlamada(numero, metodo, ruta)),
      `${lineas.join('\n')}\n`,
    );
    return {
      status: respuesta.status,
      cuerpo:
        texto === '' ? undefined : tapar(interpretar(texto), { codigo: false }),
      cabeceras: respuesta.headers,
    };
  }

  async function entrar(telefono) {
    await llamar('POST', '/api/auth/phone-number/send-otp', {
      phoneNumber: telefono,
    });
    const verificado = await llamar('POST', '/api/auth/phone-number/verify', {
      phoneNumber: telefono,
      code: codigo,
      acceptedTermsVersion: terminos ?? (raiz ? leerTerminos(raiz) : undefined),
    });
    const firmado = verificado.cabeceras.get('set-auth-token');
    if (verificado.status !== 200 || !firmado) {
      throw new Error(
        `No se pudo entrar como ${telefono} (estado ${verificado.status}).`,
      );
    }
    token = firmado;
    return { telefono };
  }

  return { llamar, entrar, carpeta, url };
}

const PALABRAS_DE_ESCRITURA =
  /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|call|do|execute|vacuum|set|reset|lock|comment|merge|refresh|reindex|listen|notify|into|pg_\w+)\b/i;

export function validarConsulta(sql) {
  const limpia = sql.trim().replace(/;+\s*$/, '');
  if (limpia === '') throw new ErrorEvidencia('La consulta está vacía.');
  const sinTextos = limpia
    .replace(/'(?:[^']|'')*'/g, "''")
    .replace(/"[^"]*"/g, '""');
  const aviso = (motivo) =>
    new ErrorEvidencia(`La consulta debe ser de solo lectura: ${motivo}.`);
  if (!/^(select|with)\b/i.test(sinTextos)) {
    throw aviso('solo empieza con SELECT o WITH');
  }
  if (/--|\/\*/.test(sinTextos)) throw aviso('sin comentarios');
  if (sinTextos.includes(';')) throw aviso('una sola sentencia');
  const palabra = sinTextos.match(PALABRAS_DE_ESCRITURA);
  if (palabra) throw aviso(`no se admite "${palabra[0]}"`);
  return limpia;
}

function correrPsql(args, env) {
  try {
    return execFileSync('psql', args, {
      env,
      encoding: 'utf8',
      timeout: 30_000,
    });
  } catch (error) {
    const detalle = String(error.stderr ?? error.message)
      .trim()
      .slice(-800);
    throw new ErrorEvidencia(`psql falló:\n${tapar(detalle)}`);
  }
}

export async function consultar({
  sql,
  nombre,
  carpeta,
  databaseUrl = process.env.VERIFICAR_DATABASE_URL ?? DATABASE_URL_LOCAL,
  ejecutar = correrPsql,
}) {
  if (!hostEsLocal(databaseUrl)) {
    throw new ErrorEvidencia(
      'La base de datos debe ser local (localhost o 127.0.0.1).',
    );
  }
  const consulta = validarConsulta(sql);
  const direccion = new URL(databaseUrl);
  direccion.searchParams.delete('schema');
  const resultado = await ejecutar(
    [direccion.href, '-X', '-v', 'ON_ERROR_STOP=1', '-c', consulta],
    {
      PATH: process.env.PATH ?? '',
      HOME: process.env.HOME ?? '',
      PGOPTIONS: '-c default_transaction_read_only=on',
      PGCONNECT_TIMEOUT: '10',
    },
  );
  mkdirSync(carpeta, { recursive: true });
  const ruta = join(carpeta, `consulta-${limpiar(basename(nombre))}.txt`);
  writeFileSync(
    ruta,
    `${consulta};\n\n${tapar(String(resultado)).trimEnd()}\n`,
  );
  return ruta;
}

export async function cargarPlaywright({
  carpetas = [
    process.env.PLAYWRIGHT_MODULOS,
    join(homedir(), '.local/share/qa-playwright/node_modules'),
    join(process.cwd(), 'node_modules'),
  ].filter(Boolean),
} = {}) {
  for (const carpeta of carpetas) {
    try {
      const requerir = createRequire(join(carpeta, 'x.js'));
      return requerir(join(carpeta, 'playwright'));
    } catch {
      continue;
    }
  }
  throw new ErrorEvidencia(
    `No se encontró Playwright. Busqué en: ${carpetas.join(', ')}. Indique la carpeta con PLAYWRIGHT_MODULOS.`,
  );
}

export async function capturar({ pantallas, url, carpeta, playwright }) {
  const { chromium } = playwright ?? (await cargarPlaywright());
  mkdirSync(carpeta, { recursive: true });
  const rutas = [];
  const navegador = await chromium.launch();
  try {
    for (const pantalla of pantallas) {
      for (const tamano of TAMANOS) {
        const contexto = await navegador.newContext({
          viewport: { width: tamano.ancho, height: tamano.alto },
        });
        try {
          const pagina = await contexto.newPage();
          await pagina.goto(`${url}${pantalla.ruta}`, {
            waitUntil: 'networkidle',
          });
          if (pantalla.preparar) await pantalla.preparar(pagina);
          const ruta = join(
            carpeta,
            nombreCaptura(pantalla.nombre, tamano.nombre),
          );
          await pagina.screenshot({ path: ruta, fullPage: true });
          rutas.push(ruta);
        } finally {
          await contexto.close();
        }
      }
    }
  } finally {
    await navegador.close();
  }
  return rutas;
}

const CARPETAS_DE_PAQUETES = ['backend', 'shared', 'app'];

function compartirDependencias(raiz, ruta) {
  const origen = join(raiz, 'node_modules');
  if (existsSync(origen)) {
    const destino = join(ruta, 'node_modules');
    mkdirSync(destino);
    for (const entrada of readdirSync(origen)) {
      if (entrada === '@destrabe') continue;
      symlinkSync(join(origen, entrada), join(destino, entrada));
    }
    const propios = join(origen, '@destrabe');
    if (existsSync(propios)) {
      mkdirSync(join(destino, '@destrabe'));
      for (const nombre of readdirSync(propios)) {
        const carpeta = basename(realpathSync(join(propios, nombre)));
        symlinkSync(join(ruta, carpeta), join(destino, '@destrabe', nombre));
      }
    }
  }
  for (const sub of CARPETAS_DE_PAQUETES) {
    const modulos = join(raiz, sub, 'node_modules');
    if (existsSync(modulos) && existsSync(join(ruta, sub))) {
      symlinkSync(modulos, join(ruta, sub, 'node_modules'));
    }
  }
}

export async function crearWorktreeTemporal(ref, raiz) {
  const ruta = mkdtempSync(join(tmpdir(), 'evidencia-base-'));
  execFileSync('git', ['worktree', 'add', '--detach', ruta, ref], {
    cwd: raiz,
    stdio: 'pipe',
  });
  compartirDependencias(raiz, ruta);
  return ruta;
}

export async function quitarWorktreeTemporal(ruta, raiz) {
  rmSync(join(ruta, 'node_modules'), { recursive: true, force: true });
  for (const sub of CARPETAS_DE_PAQUETES) {
    rmSync(join(ruta, sub, 'node_modules'), { force: true });
  }
  execFileSync('git', ['worktree', 'remove', '--force', ruta], {
    cwd: raiz,
    stdio: 'pipe',
  });
}

export async function antesYDespues({
  raiz,
  ref,
  carpeta,
  web = false,
  sinBase = false,
  crearWorktree = (r) => crearWorktreeTemporal(r, raiz),
  quitarWorktree = (ruta) => quitarWorktreeTemporal(ruta, raiz),
  levantar: subir = levantar,
  apagar: bajar = apagar,
  recorrer,
}) {
  async function fase(carpetaRaiz, destino) {
    const servidor = await subir({ raiz: carpetaRaiz, web, sinBase });
    try {
      await recorrer({
        raiz: carpetaRaiz,
        url: servidor.url,
        web: servidor.web,
        carpeta: destino,
      });
    } finally {
      await bajar({ raiz: carpetaRaiz });
    }
  }

  if (ref === undefined) {
    await fase(raiz, carpeta);
    return;
  }
  const base = await crearWorktree(ref);
  try {
    await fase(base, join(carpeta, 'antes'));
  } finally {
    await quitarWorktree(base);
  }
  await fase(raiz, join(carpeta, 'despues'));
}

export async function correrRecorrido({
  recorrido,
  url,
  web = null,
  carpeta,
  raiz,
}) {
  const modulo = await import(pathToFileURL(resolve(recorrido)).href);
  if (typeof modulo.default !== 'function') {
    throw new ErrorEvidencia(
      `El recorrido ${recorrido} debe tener export default async (ctx) => { ... }.`,
    );
  }
  const api = crearEvidencia({ url, carpeta, raiz, codigo: CODIGO_PRUEBA });
  await modulo.default({
    api,
    entrar: api.entrar,
    llamar: api.llamar,
    capturar: (pantallas) => capturar({ pantallas, url: web ?? url, carpeta }),
    consultar: (sql, nombre) => consultar({ sql, nombre, carpeta }),
    url,
    web,
    carpeta,
  });
}

const USO =
  'Uso: npm run evidencia -- <recorrido.mjs> [--base <ref>] [--carpeta <dir>] [--web] [--sin-base]\n' +
  '     npm run evidencia -- consulta "<select ...>" [nombre]';

export function leerArgumentos(argv) {
  const [primero, ...resto] = argv;
  if (primero === 'consulta') {
    const [sql, nombre = 'consulta'] = resto;
    if (!sql) throw new ErrorEvidencia(USO);
    return { orden: 'consulta', sql, nombre };
  }
  if (!primero || primero.startsWith('--')) throw new ErrorEvidencia(USO);
  const valor = (bandera) => {
    const i = resto.indexOf(bandera);
    if (i === -1) return undefined;
    const v = resto[i + 1];
    if (!v || v.startsWith('--')) throw new ErrorEvidencia(USO);
    return v;
  };
  return {
    orden: 'recorrer',
    recorrido: primero,
    ref: valor('--base'),
    carpeta: valor('--carpeta'),
    web: resto.includes('--web'),
    sinBase: resto.includes('--sin-base'),
  };
}

function listar(carpeta) {
  return readdirSync(carpeta, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name));
}

export async function main(argv, raiz = raizDelWorktree()) {
  try {
    const args = leerArgumentos(argv);
    const carpeta = resolve(raiz, args.carpeta ?? CARPETA_EVIDENCIA);
    if (args.orden === 'consulta') {
      const ruta = await consultar({
        sql: args.sql,
        nombre: args.nombre,
        carpeta,
      });
      console.log(readFileSync(ruta, 'utf8'));
      console.log(`Guardada en ${ruta}`);
      return 0;
    }
    await antesYDespues({
      raiz,
      ref: args.ref,
      carpeta,
      web: args.web,
      sinBase: args.sinBase,
      levantar: (a) =>
        levantar({
          ...a,
          databaseUrl: process.env.VERIFICAR_DATABASE_URL,
          puerto: Number(process.env.VERIFICAR_PUERTO ?? PUERTO_API),
        }),
      recorrer: ({ raiz: donde, url, web, carpeta: destino }) =>
        correrRecorrido({
          recorrido: args.recorrido,
          url,
          web,
          carpeta: destino,
          raiz: donde,
        }),
    });
    console.log(`Evidencia en ${carpeta}:`);
    for (const archivo of listar(carpeta)) console.log(`  ${archivo}`);
    return 0;
  } catch (error) {
    if (error instanceof ErrorEvidencia || error instanceof ErrorVerificar) {
      console.error(error.message);
      return 1;
    }
    throw error;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = await main(process.argv.slice(2));
}
