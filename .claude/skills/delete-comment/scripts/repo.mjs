import { execFileSync } from 'node:child_process';
import { matchesGlob } from 'node:path';
import {
  ARCHIVOS,
  IGNORADOS,
} from '../../../../scripts/eslint/sin-comentarios.mjs';

const NO_TOCAR = [...IGNORADOS, '**/migrations/**'];

export const git = (...args) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    stdio: 'pipe',
    maxBuffer: 1024 ** 3,
  });

const separar = (salida) => salida.split('\0').filter(Boolean);

export const esCodigo = (archivo) =>
  ARCHIVOS.some((patron) => matchesGlob(archivo, patron)) &&
  !NO_TOCAR.some((patron) => matchesGlob(archivo, patron));

export function listarCodigo(zona) {
  const borrados = new Set(
    separar(git('ls-files', '-z', '--deleted', '--', zona)),
  );
  return separar(
    git('ls-files', '-zco', '--exclude-standard', '--', zona),
  ).filter((archivo) => esCodigo(archivo) && !borrados.has(archivo));
}

export function buscarBase(ref) {
  try {
    return git('merge-base', ref, 'HEAD').trim();
  } catch {
    throw new Error(
      `No se encontró "${ref}". Traiga main con git fetch o use --base.`,
    );
  }
}

export const leerEn = (base, archivo) => git('show', `${base}:${archivo}`);

export function listarCambios(base, zonas) {
  const partes = separar(
    git('diff', '-z', '--name-status', '--no-renames', base, '--', ...zonas),
  );
  const cambios = [];
  for (let i = 0; i < partes.length; i += 2) {
    cambios.push({ estado: partes[i], archivo: partes[i + 1] });
  }
  const nuevos = git('ls-files', '-zo', '--exclude-standard', '--', ...zonas);
  return [
    ...cambios,
    ...separar(nuevos).map((archivo) => ({ estado: 'A', archivo })),
  ];
}
