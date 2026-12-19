import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
