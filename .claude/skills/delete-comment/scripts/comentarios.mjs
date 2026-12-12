import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import prettier from 'prettier';
import { diferencia, leerBorrables, quitarComentarios } from './codigo.mjs';
import {
  buscarBase,
  esCodigo,
  leerEn,
  listarCambios,
  listarCodigo,
} from './repo.mjs';

const LISTA = '.cache/delete-comment.json';
const BASE = 'eslint-suppressions.json';
const CATEGORIAS = ['Tautology', 'Stale', 'Excuse', 'Decision Record'];
const ISSUE = /^#\d+$/;
const ADR = /^ADR-\d{3}$/;
const USO = `Uso, desde la raíz del repo:
  comentarios.mjs inventario [zona...]   lista los comentarios para clasificar
  comentarios.mjs borrar                 borra los ya clasificados
  comentarios.mjs comprobar [zona...]    exige el mismo código que en main
  comentarios.mjs resumen                escribe el resumen para el PR
Opciones: --lista <archivo> (${LISTA}) y --base <ref> (origin/main)`;

const { values: opciones, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    lista: { type: 'string', default: LISTA },
    base: { type: 'string', default: 'origin/main' },
  },
});
const [comando, ...argumentos] = positionals;
const zonas = argumentos.length > 0 ? argumentos : ['.'];

const leer = (archivo) => readFileSync(archivo, 'utf8');
const plural = (n, palabra) => `${n} ${palabra}${n === 1 ? '' : 's'}`;
const contarLineas = (texto) => texto.split('\n').length;

function fallar(problemas) {
  if (problemas.length > 0) throw new Error(problemas.join('\n'));
}

function leerLista() {
  if (!existsSync(opciones.lista)) {
    throw new Error(`Falta ${opciones.lista}. Ejecute antes "inventario".`);
  }
  return JSON.parse(leer(opciones.lista));
}

const agrupar = (comentarios) =>
  Map.groupBy(comentarios, ({ archivo }) => archivo);

function inventario() {
  if (
    existsSync(opciones.lista) &&
    leerLista().comentarios.some(({ categoria }) => categoria)
  ) {
    throw new Error(
      `${opciones.lista} ya tiene comentarios clasificados. Bórrelo o use --lista con otro archivo.`,
    );
  }

  const archivos = new Set();
  for (const zona of zonas) {
    const codigo = listarCodigo(zona);
    if (codigo.length === 0) {
      throw new Error(`"${zona}" no existe o no tiene código.`);
    }
    codigo.forEach((archivo) => archivos.add(archivo));
  }

  const comentarios = [];
  let lineas = 0;
  for (const archivo of [...archivos].sort()) {
    const texto = leer(archivo);
    const borrables = leerBorrables(texto, archivo);
    const seVan = borrables.filter(({ queda }) => !queda);
    lineas +=
      contarLineas(texto) -
      contarLineas(quitarComentarios(texto, archivo, seVan));
    for (const { linea, texto: comentario, queda } of borrables) {
      comentarios.push({
        archivo,
        linea,
        texto: comentario,
        categoria: '',
        destino: [],
        ...(queda && { queda }),
      });
    }
  }

  mkdirSync(dirname(opciones.lista), { recursive: true });
  writeFileSync(
    opciones.lista,
    `${JSON.stringify({ zonas, comentarios }, null, 2)}\n`,
  );
  const porArchivo = agrupar(comentarios);
  for (const [archivo, suyos] of porArchivo) {
    console.log(`${String(suyos.length).padStart(5)}  ${archivo}`);
  }
  const quedan = comentarios.filter(({ queda }) => queda).length;
  console.log(
    `${plural(comentarios.length, 'comentario')} en ${plural(porArchivo.size, 'archivo')}. Se irían ${plural(lineas, 'línea')}.`,
  );
  if (quedan > 0) {
    console.log(
      `${plural(quedan, 'comentario')} en un catch vacío: se quedan y necesitan un issue.`,
    );
  }
  console.log(`Clasifique cada uno en ${opciones.lista}.`);
}

function revisarClasificacion(comentarios) {
  return comentarios.flatMap(
    ({ archivo, linea, categoria, destino = [], queda }) => {
      const donde = `${archivo}:${linea}`;
      if (!CATEGORIAS.includes(categoria)) {
        return [`${donde} necesita una categoría: ${CATEGORIAS.join(', ')}.`];
      }
      const conIssue = destino.some((d) => ISSUE.test(d));
      if ((queda || categoria === 'Excuse') && !conIssue) {
        return [`${donde} necesita un issue en destino (por ejemplo, "#12").`];
      }
      if (
        categoria === 'Decision Record' &&
        !destino.some((d) => ADR.test(d))
      ) {
        return [`${donde} necesita un ADR en destino ("ADR-009").`];
      }
      return [];
    },
  );
}

async function borrar() {
  const { comentarios } = leerLista();
  fallar(revisarClasificacion(comentarios));

  const problemas = [];
  for (const [archivo, suyos] of agrupar(comentarios)) {
    const antes = leer(archivo);
    const actuales = leerBorrables(antes, archivo);
    const coincide =
      actuales.length === suyos.length &&
      actuales.every(({ texto }, i) => texto === suyos[i].texto);
    if (!coincide) {
      problemas.push(
        `${archivo} cambió después del inventario. Haga otro solo de ese archivo.`,
      );
      continue;
    }
    const seVan = actuales.filter((_, i) => !suyos[i].queda);
    const despues = await prettier.format(
      quitarComentarios(antes, archivo, seVan),
      { ...(await prettier.resolveConfig(archivo)), filepath: archivo },
    );
    const cambio = diferencia(antes, despues, archivo);
    if (cambio) {
      problemas.push(
        `${archivo} queda como estaba: al borrar ${cambio}. Deje ese comentario con "queda": true y un issue.`,
      );
      continue;
    }
    writeFileSync(archivo, despues);
  }
  fallar(problemas);
  const quedan = comentarios.filter(({ queda }) => queda).length;
  console.log(
    `Se borraron ${plural(comentarios.length - quedan, 'comentario')} y quedan ${quedan}. Ahora ejecute "npm run lint:bajar-base".`,
  );
}

function comprobar() {
  const base = buscarBase(opciones.base);
  const problemas = [];
  let iguales = 0;
  for (const { estado, archivo } of listarCambios(base, zonas)) {
    if (archivo === BASE || archivo.startsWith('docs/')) continue;
    if (!esCodigo(archivo)) {
      problemas.push(`${archivo} no entra en una limpieza de comentarios.`);
    } else if (estado !== 'M') {
      problemas.push(`${archivo} se creó, se borró o cambió de tipo.`);
    } else {
      const cambio = diferencia(leerEn(base, archivo), leer(archivo), archivo);
      if (cambio) problemas.push(`${archivo} ${cambio}.`);
      else iguales += 1;
    }
  }
  fallar(problemas);
  console.log(
    `Mismo código que en ${opciones.base}: ${plural(iguales, 'archivo')} de código sin más cambios que sus comentarios.`,
  );
}

function revisarAdr(adr) {
  const carpeta = 'docs/adr';
  const archivo = readdirSync(carpeta).find((n) => n.startsWith(`${adr}-`));
  if (!archivo) return [`${adr} no existe en ${carpeta}.`];
  return leer(`${carpeta}/README.md`).includes(archivo)
    ? []
    : [`${adr} no está en el índice ${carpeta}/README.md.`];
}

function resumen() {
  const { comentarios } = leerLista();
  const destinos = [
    ...new Set(comentarios.flatMap(({ destino = [] }) => destino)),
  ].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  const adrs = destinos.filter((d) => ADR.test(d));
  fallar([...revisarClasificacion(comentarios), ...adrs.flatMap(revisarAdr)]);

  const base = buscarBase(opciones.base);
  const tocados = new Set(comentarios.map(({ archivo }) => archivo));
  let lineas = 0;
  for (const archivo of tocados) {
    lineas += contarLineas(leerEn(base, archivo)) - contarLineas(leer(archivo));
  }
  const filas = CATEGORIAS.map((categoria) => {
    const suyos = comentarios.filter((c) => c.categoria === categoria);
    const destino = [...new Set(suyos.flatMap((c) => c.destino ?? []))];
    return [categoria, suyos.length, destino.sort().join(', ')];
  });
  const quedan = comentarios.filter(({ queda }) => queda).length;
  console.log(
    [
      '| Categoría | Comentarios | Destino |',
      '| --- | --- | --- |',
      ...[...filas, ['Total', comentarios.length, '']].map(
        (fila) => `| ${fila.join(' | ')} |`,
      ),
      '',
      `- Issues: ${destinos.filter((d) => ISSUE.test(d)).join(', ') || 'ninguno'}`,
      `- ADR: ${adrs.join(', ') || 'ninguno'}`,
      `- Comentarios que quedan: ${quedan}`,
      `- Líneas borradas: ${lineas}`,
    ].join('\n'),
  );
}

const COMANDOS = { inventario, borrar, comprobar, resumen };

try {
  if (!Object.hasOwn(COMANDOS, comando ?? '')) throw new Error(USO);
  await COMANDOS[comando]();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
