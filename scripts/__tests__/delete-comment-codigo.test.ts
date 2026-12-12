import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import * as skill from '../../.claude/skills/delete-comment/scripts/codigo.mjs';

const diferencia = (antes: string, despues: string, archivo = 'a.tsx') =>
  skill.diferencia(antes, despues, archivo) as string | null;

describe('diferencia: solo se quitaron comentarios', () => {
  it.each([
    ['de línea', 'const a = 1; // uno\n', 'const a = 1;\n'],
    ['de bloque', '/* uno */\nconst a = 1;\n', 'const a = 1;\n'],
    [
      'JSDoc en un tipo',
      'interface A {\n  /** uno */\n  b: string;\n}\n',
      'interface A {\n  b: string;\n}\n',
    ],
    [
      'de JSX',
      'const a = (\n  <V>\n    {/* uno */}\n    <T />\n  </V>\n);\n',
      'const a = (\n  <V>\n    <T />\n  </V>\n);\n',
    ],
    [
      'con coma final que Prettier quita',
      'f(\n  // uno\n  a,\n);\n',
      'f(a);\n',
    ],
    [
      'con paréntesis que Prettier quita',
      'const a = (\n  // uno\n  <V />\n);\n',
      'const a = <V />;\n',
    ],
    [
      'en una unión que Prettier junta',
      'type A =\n  // uno\n  | B\n  | C;\n',
      'type A = B | C;\n',
    ],
  ])('pasa con un comentario %s', (_caso, antes, despues) => {
    expect(diferencia(antes, despues)).toBeNull();
  });
});

describe('diferencia: cambió el código', () => {
  it.each([
    ['un valor', 'const a = 1; // uno\n', 'const a = 2;\n'],
    ['un operador', 'a = b + c; // uno\n', 'a = b - c;\n'],
    ['un prefijo', 'a = !b; // uno\n', 'a = b;\n'],
    ['const por let', 'const a = 1; // uno\n', 'let a = 1;\n'],
    [
      'un tipo',
      'type A = { b: string }; // uno\n',
      'type A = { b: number };\n',
    ],
    [
      'un campo opcional',
      'type A = { b: string };\n',
      'type A = { b?: string };\n',
    ],
    [
      'import type',
      "import type { A } from 'a';\n",
      "import { A } from 'a';\n",
    ],
    ['una línea borrada', 'f(); // uno\ng();\n', 'f();\n'],
    ['una cadena', "a = '// uno';\n", "a = '';\n"],
    ['una plantilla', 'a = `// uno ${b}`;\n', 'a = `${b}`;\n'],
    ['un texto de JSX', 'a = <T>hola</T>;\n', 'a = <T>chao</T>;\n'],
    ['un hueco de arreglo', 'a = [b, ,];\n', 'a = [b,];\n'],
    ['la agrupación', 'a = (b + c) * d;\n', 'a = b + c * d;\n'],
    ['el corte de ?.', 'a = (b?.c).d;\n', 'a = b?.c.d;\n'],
    [
      'el return',
      'function f() {\n  return /* uno */ a;\n}\n',
      'function f() {\n  return;\n  a;\n}\n',
    ],
    ['una directiva', '// @ts-expect-error uno\nf();\n', 'f();\n'],
    ['código que no compila', 'f(); // uno\n', 'f(;\n'],
  ])('falla con %s', (_caso, antes, despues) => {
    expect(diferencia(antes, despues)).toEqual(expect.any(String));
  });

  it('dice en qué línea empieza la diferencia', () => {
    expect(diferencia('f();\ng(1);\n', 'f();\ng(2);\n')).toContain('línea 2');
  });
});
