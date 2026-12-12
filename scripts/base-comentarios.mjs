import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import {
  ARCHIVOS,
  IGNORADOS,
  NOMBRE_REGLA,
  plugin,
} from './eslint/sin-comentarios.mjs';

const BASE = 'eslint-suppressions.json';

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' });

const total = (conteos) =>
  Object.values(conteos).reduce((suma, conteo) => suma + conteo, 0);

function leerConteos(json) {
  return Object.fromEntries(
    Object.entries(JSON.parse(json))
      .filter(([, reglas]) => reglas[NOMBRE_REGLA])
      .map(([archivo, reglas]) => [archivo, reglas[NOMBRE_REGLA].count]),
  );
}

function leerConteosDe(ref) {
  git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
  if (!git('ls-tree', '--name-only', ref, '--', BASE).trim()) return null;
  return leerConteos(git('show', `${ref}:${BASE}`));
}

async function contarComentarios() {
  const eslint = new ESLint({
    allowInlineConfig: false,
    overrideConfigFile: true,
    overrideConfig: [
      { ignores: IGNORADOS },
      {
        files: ARCHIVOS,
        languageOptions: { parser: tseslint.parser },
        plugins: { destrabe: plugin },
        rules: { [NOMBRE_REGLA]: 'error' },
      },
    ],
  });
  const conteos = {};
  const problemas = [];
  for (const { filePath, messages } of await eslint.lintFiles(['.'])) {
    const archivo = relative(process.cwd(), filePath).split(sep).join('/');
    for (const { fatal, line, message, messageId, ruleId } of messages) {
      if (fatal || messageId === 'directivaProhibida') {
        problemas.push(`${archivo}:${line} ${message}`);
      } else if (ruleId === NOMBRE_REGLA) {
        conteos[archivo] = (conteos[archivo] ?? 0) + 1;
      }
    }
  }
  return { conteos, problemas };
}

function compararArchivos(base, reales) {
  return [...new Set([...Object.keys(base), ...Object.keys(reales)])]
    .sort()
    .filter((archivo) => (base[archivo] ?? 0) !== (reales[archivo] ?? 0))
    .map(
      (archivo) =>
        `${archivo} tiene ${reales[archivo] ?? 0} comentarios y la base dice ${base[archivo] ?? 0}. Si borró comentarios o el archivo, ejecute "npm run lint:bajar-base"; si agregó, quítelos.`,
    );
}

async function controlar(ref) {
  if (!existsSync(BASE)) return [`Falta ${BASE}.`];

  let anterior;
  try {
    anterior = leerConteosDe(ref);
  } catch {
    return [`No se pudo leer la base de "${ref}". Traiga main con git fetch.`];
  }

  const base = leerConteos(readFileSync(BASE, 'utf8'));
  const { conteos, problemas } = await contarComentarios();
  problemas.push(...compararArchivos(base, conteos));

  const ahora = total(base);
  if (anterior && ahora > total(anterior)) {
    problemas.push(
      `La base de comentarios sube de ${total(anterior)} a ${ahora}. Solo puede bajar. Si main bajó hace poco, rebase la rama.`,
    );
  }
  if (problemas.length === 0) {
    const antes = anterior ? total(anterior) : 'sin base';
    console.log(`Comentarios en la base: ${ahora} (antes: ${antes}).`);
  }
  return problemas;
}

const problemas = await controlar(process.argv[2] ?? 'origin/main');
if (problemas.length > 0) {
  console.error(problemas.join('\n'));
  process.exitCode = 1;
}
