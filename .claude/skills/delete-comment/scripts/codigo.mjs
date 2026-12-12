import ts from 'typescript';
import tseslint from 'typescript-eslint';
import { clasificar } from '../../../../scripts/eslint/sin-comentarios.mjs';

const TIPO_SCRIPT = {
  ts: ts.ScriptKind.TS,
  mts: ts.ScriptKind.TS,
  cts: ts.ScriptKind.TS,
  tsx: ts.ScriptKind.TSX,
};

function leerArbol(texto, archivo) {
  const extension = archivo.split('.').at(-1);
  const arbol = ts.createSourceFile(
    archivo,
    texto,
    ts.ScriptTarget.Latest,
    true,
    TIPO_SCRIPT[extension] ?? ts.ScriptKind.JSX,
  );
  const [error] = arbol.parseDiagnostics;
  if (error) {
    throw new Error(ts.flattenDiagnosticMessageText(error.messageText, ' '));
  }
  return arbol;
}

export function leerComentarios(texto, archivo) {
  const { ast } = tseslint.parser.parseForESLint(texto.replace(/^#!/, '//'), {
    comment: true,
    filePath: archivo,
    loc: true,
    range: true,
    ecmaFeatures: { jsx: !/\.[cm]?ts$/.test(archivo) },
  });
  return ast.comments.map((comentario) => ({
    tipo: clasificar(comentario, texto, archivo),
    linea: comentario.loc.start.line,
    inicio: comentario.range[0],
    fin: comentario.range[1],
    texto: texto.slice(...comentario.range),
  }));
}

function sinParentesis(nodo) {
  if (ts.isParenthesizedTypeNode(nodo)) return nodo.type;
  if (!ts.isParenthesizedExpression(nodo)) return null;
  const dentro = nodo.expression;
  const cambiaElSentido =
    dentro.flags & ts.NodeFlags.OptionalChain || ts.isStringLiteral(dentro);
  return cambiaElSentido ? null : dentro;
}

function esComaFinal(hijos, indice) {
  return (
    indice === hijos.length - 1 &&
    hijos[indice].kind === ts.SyntaxKind.CommaToken &&
    !ts.isOmittedExpression(hijos[indice - 1])
  );
}

function esBarraInicial(padre, hijos, indice) {
  return (
    indice === 0 &&
    (ts.isUnionTypeNode(padre) || ts.isIntersectionTypeNode(padre)) &&
    [ts.SyntaxKind.BarToken, ts.SyntaxKind.AmpersandToken].includes(
      hijos[0].kind,
    )
  );
}

const textoJsx = (texto) =>
  texto
    .split(/\r?\n/)
    .map((linea, i, lineas) => {
      const izquierda = i === 0 ? linea : linea.replace(/^[ \t]+/, '');
      return i === lineas.length - 1
        ? izquierda
        : izquierda.replace(/[ \t]+$/, '');
    })
    .filter(Boolean)
    .join(' ');

function piezas(arbol) {
  const salida = [];
  const agregar = (valor, nodo) =>
    salida.push({ valor, posicion: nodo.getStart(arbol) });

  function recorrer(nodo) {
    if (ts.isJsxExpression(nodo) && !nodo.expression) return;
    const dentro = sinParentesis(nodo);
    if (dentro) return recorrer(dentro);
    if (ts.isJsxText(nodo)) {
      const texto = textoJsx(nodo.text);
      if (texto) agregar(`JsxText ${texto}`, nodo);
      return;
    }
    const hijos = nodo.getChildren(arbol).filter((hijo) => !ts.isJSDoc(hijo));
    const nombre = ts.SyntaxKind[nodo.kind];
    if (hijos.length === 0) {
      agregar(`${nombre} ${nodo.getText(arbol)}`, nodo);
      return;
    }
    agregar(`(${nombre}`, nodo);
    const esLista = nodo.kind === ts.SyntaxKind.SyntaxList;
    hijos.forEach((hijo, indice) => {
      if (esLista && esComaFinal(hijos, indice)) return;
      if (esLista && esBarraInicial(nodo.parent, hijos, indice)) return;
      recorrer(hijo);
    });
    agregar(')', nodo);
  }

  recorrer(arbol);
  return salida;
}

const directivas = (texto, archivo) =>
  leerComentarios(texto, archivo)
    .filter(({ tipo }) => tipo !== 'comentario')
    .map((comentario) => comentario.texto)
    .join('\n');

export function diferencia(antes, despues, archivo) {
  try {
    const arbol = leerArbol(despues, archivo);
    const originales = piezas(leerArbol(antes, archivo));
    const nuevas = piezas(arbol);
    const total = Math.max(originales.length, nuevas.length);
    for (let i = 0; i < total; i += 1) {
      if (originales[i]?.valor === nuevas[i]?.valor) continue;
      const posicion = nuevas[i]?.posicion ?? despues.length;
      const { line } = arbol.getLineAndCharacterOfPosition(posicion);
      return `cambió el código desde la línea ${line + 1}`;
    }
    return directivas(antes, archivo) === directivas(despues, archivo)
      ? null
      : 'cambió una directiva';
  } catch (error) {
    return `no se pudo leer: ${error.message}`;
  }
}

function leerZonas(texto, archivo) {
  const arbol = leerArbol(texto, archivo);
  const jsxVacios = [];
  const catchVacios = [];
  const visitar = (nodo) => {
    const rango = { inicio: nodo.getStart(arbol), fin: nodo.end };
    if (ts.isJsxExpression(nodo) && !nodo.expression) jsxVacios.push(rango);
    if (
      ts.isBlock(nodo) &&
      ts.isCatchClause(nodo.parent) &&
      nodo.statements.length === 0
    ) {
      catchVacios.push(rango);
    }
    ts.forEachChild(nodo, visitar);
  };
  visitar(arbol);
  return { jsxVacios, catchVacios };
}

const contiene = (zona, { inicio, fin }) =>
  zona.inicio <= inicio && fin <= zona.fin;

export function leerBorrables(texto, archivo) {
  const { catchVacios } = leerZonas(texto, archivo);
  return leerComentarios(texto, archivo)
    .filter(({ tipo }) => tipo === 'comentario')
    .map((comentario) => ({
      ...comentario,
      queda: catchVacios.some((zona) => contiene(zona, comentario)),
    }));
}

function cortar(texto, { inicio, fin }) {
  const antes = texto.slice(0, inicio);
  const despues = texto.slice(fin);
  const principio = antes.slice(antes.lastIndexOf('\n') + 1);
  const salto = despues.indexOf('\n');
  const resto = salto === -1 ? despues : despues.slice(0, salto);
  if (resto.trim()) {
    return /\S$/.test(antes) ? `${antes} ${despues}` : antes + despues;
  }
  if (principio.trim()) return antes.trimEnd() + despues.slice(resto.length);
  return (
    antes.slice(0, antes.length - principio.length) +
    despues.slice(salto === -1 ? despues.length : salto + 1)
  );
}

export function quitarComentarios(texto, archivo, borrar) {
  const { jsxVacios } = leerZonas(texto, archivo);
  const todos = leerComentarios(texto, archivo);
  const seVa = (c) => borrar.some(({ inicio }) => inicio === c.inicio);
  const rangos = new Map();
  for (const comentario of borrar) {
    const jsx = jsxVacios.find(
      (zona) =>
        contiene(zona, comentario) &&
        todos.filter((c) => contiene(zona, c)).every(seVa),
    );
    const rango = jsx ?? comentario;
    rangos.set(rango.inicio, rango);
  }
  return [...rangos.values()]
    .sort((a, b) => b.inicio - a.inicio)
    .reduce(cortar, texto);
}
