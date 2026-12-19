import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { DATABASE_URL_LOCAL, hostEsLocal } from './verificar.mjs';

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

export function tapar(valor) {
  if (typeof valor === 'string') {
    return PATRONES_EN_TEXTO.reduce((t, p) => t.replace(p, TAPADO), valor);
  }
  if (Array.isArray(valor)) return valor.map(tapar);
  if (valor !== null && typeof valor === 'object') {
    const salida = {};
    for (const [clave, v] of Object.entries(valor)) {
      if (CLAVES_SENSIBLES.test(clave)) salida['campo-tapado'] = TAPADO;
      else if (CLAVES_CON_VALOR_TAPADO.test(clave)) salida[clave] = TAPADO;
      else salida[clave] = tapar(v);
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

function formatear(valor) {
  if (valor === undefined) return '(sin cuerpo)';
  if (typeof valor === 'string') return tapar(valor);
  return JSON.stringify(tapar(valor), null, 2);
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
      `Recibido: ${formatear(texto === '' ? undefined : interpretar(texto))}`,
    ];
    writeFileSync(
      join(carpeta, nombreLlamada(numero, metodo, ruta)),
      `${lineas.join('\n')}\n`,
    );
    return {
      status: respuesta.status,
      cuerpo: texto === '' ? undefined : tapar(interpretar(texto)),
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
  const resultado = await ejecutar(
    [databaseUrl, '-X', '-v', 'ON_ERROR_STOP=1', '-c', consulta],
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
