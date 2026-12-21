import { describe, expect, it } from 'vitest';
import {
  main,
  revisarLineasCommit,
  // @ts-expect-error módulo .mjs sin tipos
} from '../validar-lineas-commit.mjs';

const commit = (message: string, extra = {}) => ({
  sha: 'abcdef1234567890',
  parents: 1,
  author: 'dev',
  message,
  ...extra,
});

const enlace = `https://example.com/${'a'.repeat(90)}`;

function correr(commits: object[]) {
  const salida: string[] = [];
  const codigo = main(commits.map((c) => JSON.stringify(c)).join('\n'), {
    log: (linea: string) => salida.push(linea),
  });
  return { codigo, salida: salida.join('\n') };
}

describe('revisarLineasCommit', () => {
  it('acepta 72 caracteres en el asunto y en el cuerpo', () => {
    const mensaje = `${'a'.repeat(72)}\n\n${'b'.repeat(72)}`;
    expect(revisarLineasCommit([commit(mensaje)])).toEqual([]);
  });

  it('rechaza un asunto de 73 con su commit, línea y largo', () => {
    const texto = 'a'.repeat(73);
    expect(revisarLineasCommit([commit(texto)])).toEqual([
      { sha: 'abcdef1234567890', linea: 1, largo: 73, texto },
    ]);
  });

  it('señala cada línea larga del cuerpo de cada commit', () => {
    const problemas = revisarLineasCommit([
      commit(`ok\n\ncorta\n${'b'.repeat(73)}`),
      commit(`ok\r\n\r\n${'c'.repeat(75)}\r\n`, { sha: '1111111222' }),
    ]);
    expect(
      problemas.map((p: { linea: number; largo: number }) => [
        p.linea,
        p.largo,
      ]),
    ).toEqual([
      [4, 73],
      [3, 75],
    ]);
  });

  it('cuenta como uno una letra con tilde o un emoji', () => {
    const compuesta = 'á'.normalize('NFC').repeat(72);
    const descompuesta = 'á'.normalize('NFD').repeat(72);
    const emoji = '👩‍💻'.repeat(72);
    const mensaje = `${compuesta}\n\n${descompuesta}\n${emoji}`;
    expect(revisarLineasCommit([commit(mensaje)])).toEqual([]);
  });

  it('deja pasar las líneas Co-Authored-By largas', () => {
    const firma = `Co-Authored-By: ${'Nombre '.repeat(12)}<a@b.co>`;
    const mensaje = `ok\n\n${firma}\n${firma.toLowerCase()}`;
    expect(revisarLineasCommit([commit(mensaje)])).toEqual([]);
  });

  it('deja pasar un enlace largo solo en su línea', () => {
    const mensaje = `ok\n\n${enlace}\n  <${enlace}>`;
    expect(revisarLineasCommit([commit(mensaje)])).toEqual([]);
  });

  it('cuenta un enlace acompañado de texto', () => {
    const mensaje = `ok\n\nVer ${enlace}\n- ${enlace}\n${enlace} y más`;
    expect(revisarLineasCommit([commit(mensaje)])).toHaveLength(3);
  });

  it('omite merges y commits de Dependabot', () => {
    const largo = 'a'.repeat(120);
    expect(
      revisarLineasCommit([
        commit(largo, { parents: 2 }),
        commit(largo, { author: 'dependabot[bot]' }),
      ]),
    ).toEqual([]);
  });

  it('revisa un commit sin autor reconocido por GitHub', () => {
    const problemas = revisarLineasCommit([
      commit('a'.repeat(73), { author: null }),
    ]);
    expect(problemas).toHaveLength(1);
  });
});

describe('main', () => {
  it('termina en 0 con commits cortos', () => {
    expect(correr([commit('fix: algo')]).codigo).toBe(0);
  });

  it('falla diciendo el commit, la línea y cómo arreglarlo', () => {
    const { codigo, salida } = correr([
      commit(`fix: algo\n\n100%\r ${'a'.repeat(70)}`),
    ]);
    expect(codigo).toBe(1);
    expect(salida).toContain(
      '::error::Commit abcdef1, línea 3: 76 caracteres; el máximo es 72: ' +
        '100%25%0D a',
    );
    expect(salida).toContain('git commit --amend');
    expect(salida).toContain('git rebase -i origin/main');
    expect(salida).toContain('git push --force-with-lease');
  });
});
