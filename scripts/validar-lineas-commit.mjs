import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MAXIMO = 72;
const AUTOR_EXENTO = 'dependabot[bot]';
const CO_AUTOR = /^co-authored-by:/i;
const ENLACE_SOLO = /^\s*<?https?:\/\/\S+$/;

const grafemas = new Intl.Segmenter('es', { granularity: 'grapheme' });

const largoDe = (linea) => [...grafemas.segment(linea)].length;

const esExenta = (linea) => CO_AUTOR.test(linea) || ENLACE_SOLO.test(linea);

const escapar = (texto) => texto.replaceAll('%', '%25').replaceAll('\r', '%0D');

export function revisarLineasCommit(commits) {
  return commits
    .filter((c) => c.parents < 2 && c.author !== AUTOR_EXENTO)
    .flatMap(({ sha, message }) =>
      message.split('\n').flatMap((cruda, indice) => {
        const texto = cruda.trimEnd();
        const largo = largoDe(texto);
        return largo > MAXIMO && !esExenta(texto)
          ? [{ sha, linea: indice + 1, largo, texto }]
          : [];
      }),
    );
}

export function main(entrada, salida = console) {
  const commits = entrada
    .split('\n')
    .filter(Boolean)
    .map((linea) => JSON.parse(linea));
  const problemas = revisarLineasCommit(commits);
  if (problemas.length === 0) {
    salida.log(`Ninguna línea de commit pasa de ${MAXIMO} caracteres.`);
    return 0;
  }
  for (const { sha, linea, largo, texto } of problemas) {
    salida.log(
      `::error::Commit ${sha.slice(0, 7)}, línea ${linea}: ${largo} caracteres; ` +
        `el máximo es ${MAXIMO}: ${escapar(texto)}`,
    );
  }
  salida.log(
    'La línea 1 es el asunto. Para arreglarlo, parta la línea con ' +
      '«git commit --amend» (último commit) o «git rebase -i origin/main» ' +
      '(commits anteriores) y vuelva a subir con «git push --force-with-lease».',
  );
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = main(readFileSync(0, 'utf8'));
}
