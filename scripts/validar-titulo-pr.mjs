// Regla del título de PR: Conventional Commits 1.0.0 (issue #39).
// Se usa desde .github/workflows/titulo-pr.yml y se prueba con vitest.
import { pathToFileURL } from 'node:url';

export const TIPOS = [
  'feat',
  'fix',
  'perf',
  'refactor',
  'test',
  'docs',
  'style',
  'build',
  'ci',
  'chore',
  'revert',
];

const FORMATO = new RegExp(`^(${TIPOS.join('|')})(\\([^()\\s]+\\))?!?: \\S.*$`);

export function validarTituloPr(titulo) {
  if (FORMATO.test(titulo ?? '')) return { ok: true, mensaje: '' };
  return {
    ok: false,
    mensaje:
      `El título del PR no sigue Conventional Commits: "${titulo ?? ''}".\n` +
      'Formato: tipo(ámbito): descripción (ámbito opcional, "!" opcional antes de los dos puntos).\n' +
      `Tipos: ${TIPOS.join(', ')}.\n` +
      'Ejemplo: fix(app): corregir el teclado en el modal',
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { ok, mensaje } = validarTituloPr(process.env.TITULO_PR);
  if (!ok) {
    console.error(
      `::error title=Título del PR::${mensaje.replace(/\n/g, '%0A')}`,
    );
    console.error(mensaje);
    process.exit(1);
  }
  console.log(`Título válido: ${process.env.TITULO_PR}`);
}
