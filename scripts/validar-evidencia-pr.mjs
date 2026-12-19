import { pathToFileURL } from 'node:url';

const TIPOS_ESTRICTOS = ['feat', 'fix', 'hotfix', 'refactor', 'perf'];
const AUTOR_EXENTO = 'dependabot[bot]';
const FORMATO_TITULO = /^([a-z]+)(\([^()\s]+\))?!?: /;

const COMO_SE_PROBO = 'Cómo se probó';
const EVIDENCIA = 'Evidencia';
const RED_GREEN = 'RED → GREEN';

const normalizar = (texto) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const ES_COMO_SE_PROBO = (t) => normalizar(t) === 'como se probo';
const ES_EVIDENCIA = (t) => normalizar(t) === 'evidencia';
const ES_RED_GREEN = (t) =>
  /^red\s*(→|->|=>|\/|y|a)\s*green$/.test(normalizar(t));

function limpiar(cuerpo) {
  const sinComentarios = (cuerpo ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/<!--[\s\S]*?(-->|$)/g, '');
  const lineas = [];
  let enBloque = false;
  for (const linea of sinComentarios.split('\n')) {
    if (/^\s{0,3}(```|~~~)/.test(linea)) {
      enBloque = !enBloque;
      lineas.push({ texto: '', codigo: true });
    } else {
      lineas.push({ texto: linea, codigo: enBloque });
    }
  }
  return lineas;
}

function secciones(cuerpo) {
  const lineas = limpiar(cuerpo);
  const resultado = [];
  for (let i = 0; i < lineas.length; i++) {
    const { texto, codigo } = lineas[i];
    const m = !codigo && /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(texto);
    if (!m) continue;
    const nivel = m[1].length;
    const contenido = [];
    for (let j = i + 1; j < lineas.length; j++) {
      const sig = lineas[j];
      const h = !sig.codigo && /^ {0,3}(#{1,6})\s+/.exec(sig.texto);
      if (h && h[1].length <= nivel) break;
      contenido.push(sig);
    }
    resultado.push({ titulo: m[2], contenido });
  }
  return resultado;
}

const textoDe = (seccion) =>
  seccion.contenido
    .map((l) => l.texto)
    .join('\n')
    .trim();

const tieneImagen = (seccion) =>
  seccion.contenido.some(
    (l) =>
      !l.codigo &&
      (/!\[[^\]]*\]\([^)\s]+/.test(l.texto) || /<img\s/i.test(l.texto)),
  );

const tieneSinCambioVisible = (seccion) =>
  seccion.contenido.some(
    (l) => !l.codigo && /^\s*Sin cambio visible:\s*\S/.test(l.texto),
  );

function evaluar(lista, esSeccion, extra) {
  const candidatas = lista.filter((s) => esSeccion(s.titulo));
  if (candidatas.length === 0) return false;
  return candidatas.some((s) => textoDe(s) !== '' && (!extra || extra(s)));
}

export function tipoDelTitulo(titulo) {
  return FORMATO_TITULO.exec(titulo ?? '')?.[1] ?? null;
}

export function validarEvidenciaPr({ titulo, cuerpo, autor }) {
  if (autor === AUTOR_EXENTO) return { ok: true, faltantes: [], mensaje: '' };

  const tipo = tipoDelTitulo(titulo);
  const estricto = tipo === null || TIPOS_ESTRICTOS.includes(tipo);
  const lista = secciones(cuerpo);
  const faltantes = [];

  if (!evaluar(lista, ES_COMO_SE_PROBO)) faltantes.push(COMO_SE_PROBO);
  if (estricto) {
    const conEvidencia = (s) => tieneImagen(s) || tieneSinCambioVisible(s);
    if (!evaluar(lista, ES_EVIDENCIA, conEvidencia)) {
      const hayEncabezado = lista.some((s) => ES_EVIDENCIA(s.titulo));
      faltantes.push(
        hayEncabezado
          ? `${EVIDENCIA} (sin imagen ni línea "Sin cambio visible: <motivo>")`
          : EVIDENCIA,
      );
    }
    if (!evaluar(lista, ES_RED_GREEN)) faltantes.push(RED_GREEN);
  }

  if (faltantes.length === 0) return { ok: true, faltantes, mensaje: '' };

  const detalle = faltantes.map((f) => `- Falta: ${f}`).join('\n');
  return {
    ok: false,
    faltantes,
    mensaje:
      `Al cuerpo del PR le falta evidencia (tipo "${tipo ?? 'desconocido'}"):\n` +
      `${detalle}\n` +
      'Cada sección es un encabezado Markdown con contenido, por ejemplo "## Cómo se probó".\n' +
      '"Evidencia" lleva al menos una imagen o una línea "Sin cambio visible: <motivo>".\n' +
      'Edite el cuerpo del PR: el check se vuelve a correr solo, sin otro commit.',
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { ok, mensaje } = validarEvidenciaPr({
    titulo: process.env.TITULO_PR,
    cuerpo: process.env.CUERPO_PR,
    autor: process.env.AUTOR_PR,
  });
  if (!ok) {
    console.error(
      `::error title=Evidencia del PR::${mensaje.replace(/\n/g, '%0A')}`,
    );
    console.error(mensaje);
    process.exit(1);
  }
  console.log('Evidencia del PR completa.');
}
