export const NOMBRE_REGLA = 'destrabe/sin-comentarios';

export const ARCHIVOS = ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'];

export const IGNORADOS = [
  '**/dist/**',
  '**/node_modules/**',
  '**/coverage/**',
  '**/.expo/**',
  '**/generated/**',
];

const DIRECTIVA_ESLINT =
  /^\s*(eslint(?:-disable(?:-next-line|-line)?|-enable)?)(?:\s+([\s\S]*))?$/;
const NOMBRE_VALIDO = /^[@\w-]+(?:\/[\w-]+)*$/;
const SOLO_EN_BLOQUE = ['eslint-disable', 'eslint-enable'];
const ARCHIVO_JS = /\.[cm]?jsx?$/;

function clasificarEslint(comentario) {
  const [sinRazon] = comentario.value.split(/\s-{2,}\s/);
  const partes = DIRECTIVA_ESLINT.exec(sinRazon);
  if (!partes) return null;

  const [, directiva, resto = ''] = partes;
  if (resto.includes(NOMBRE_REGLA)) return 'directivaProhibida';
  if (directiva === 'eslint') return 'comentario';

  const reglas = resto
    .split(',')
    .map((regla) => regla.trim())
    .filter(Boolean);
  if (reglas.length === 0 && directiva.startsWith('eslint-disable')) {
    return 'directivaProhibida';
  }
  const aplica =
    comentario.type === 'Block' || !SOLO_EN_BLOQUE.includes(directiva);
  const nombradas =
    reglas.length > 0 && reglas.every((regla) => NOMBRE_VALIDO.test(regla));
  return aplica && nombradas ? 'permitido' : 'comentario';
}

function esOtraDirectiva({ type, value }, texto, inicio, archivo) {
  if (inicio === 0 && texto.startsWith('#!')) return true;
  if (/^\s*@ts-expect-error\b/.test(value)) return true;
  if (type === 'Line') return /^\/\s*<reference\s[^>]*\/>\s*$/.test(value);
  if (/^\s*[#@]__PURE__\s*$/.test(value)) return true;
  return (
    ARCHIVO_JS.test(archivo) &&
    /^\*[\s*]*@type\s*\{[\s\S]*\}[\s*]*$/.test(value)
  );
}

export function clasificar(comentario, texto, archivo) {
  const tipo = clasificarEslint(comentario);
  if (tipo && tipo !== 'comentario') return tipo;
  return esOtraDirectiva(comentario, texto, comentario.range[0], archivo)
    ? 'permitido'
    : 'comentario';
}

const sinComentarios = {
  meta: {
    type: 'suggestion',
    docs: { description: 'El código va sin comentarios.' },
    schema: [],
    messages: {
      comentario:
        'El código va sin comentarios. Si es una decisión, escríbala en un ADR (docs/adr/); si justifica algo a medias, abra un issue; si no, bórrelo.',
      directivaProhibida:
        'Use eslint-disable solo con el nombre de la regla que necesita, y nunca para apagar destrabe/sin-comentarios.',
    },
  },
  create(context) {
    const { sourceCode, filename } = context;
    return {
      Program() {
        for (const comentario of sourceCode.getAllComments()) {
          const tipo = clasificar(comentario, sourceCode.text, filename);
          if (tipo === 'permitido') continue;
          context.report({ loc: comentario.loc, messageId: tipo });
        }
      },
    };
  },
};

export const plugin = { rules: { 'sin-comentarios': sinComentarios } };
