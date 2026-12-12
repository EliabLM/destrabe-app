import tseslint from 'typescript-eslint';
import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import { ARCHIVOS, NOMBRE_REGLA, plugin } from '../eslint/sin-comentarios.mjs';

function revisar(codigo: string, archivo = 'ejemplo.tsx') {
  const mensajes = new Linter().verify(
    codigo,
    [
      {
        files: ARCHIVOS,
        languageOptions: { parser: tseslint.parser as Linter.Parser },
        plugins: { destrabe: plugin },
        rules: { [NOMBRE_REGLA]: 'error' },
      },
    ],
    { filename: archivo, allowInlineConfig: false },
  );
  expect(mensajes.filter((m) => m.ruleId !== NOMBRE_REGLA)).toEqual([]);
  return mensajes;
}

describe('regla destrabe/sin-comentarios', () => {
  it.each([
    ['de línea', 'const a = 1; // suma'],
    ['de bloque', '/* suma */ const a = 1;'],
    ['JSDoc', '/** Suma dos números. */\nfunction f() {}'],
    ['de JSX', 'const a = <V>{/* título */}</V>;'],
    ['entre atributos de JSX', 'const a = <V /* ancho */ b />;'],
    ['@ts-ignore', '// @ts-ignore\nconst a = 1;'],
    ['@ts-nocheck', '// @ts-nocheck\nconst a = 1;'],
    ['que menciona una directiva', '// quitar el @ts-expect-error\nf();'],
    ['eslint-disable con frase', '/* eslint-disable por ahora no */'],
    ['eslint-disable de línea', '// eslint-disable no-console\nf();'],
    ['eslint-enable sin regla', '/* eslint-enable */'],
    ['de configuración', '/* eslint no-console: "off" */'],
    ['@type en TypeScript', '/** @type {string} */\nconst a = 1;'],
    ['#! fuera de la primera línea', 'f();\n//#!/usr/bin/env node'],
  ])('rechaza un comentario %s', (_caso, codigo) => {
    expect(revisar(codigo)).toHaveLength(1);
  });

  it('cuenta cada comentario', () => {
    expect(revisar('// uno\n// dos\nf(); /* tres */')).toHaveLength(3);
  });

  it('explica qué hacer', () => {
    const [{ message }] = revisar('// nota');
    expect(message).toContain('ADR');
    expect(message).toContain('issue');
  });

  it.each([
    ['cadena', 'const a = "// no es comentario";'],
    ['URL', "const a = 'https://destrabe.posagil.com';"],
    ['plantilla', 'const a = `/* ${b} */ // c`;'],
    ['expresión regular', 'const a = /\\/\\/.*/;'],
    ['texto de JSX', 'const a = <T>https://posagil.com</T>;'],
  ])('deja pasar una %s que parece comentario', (_caso, codigo) => {
    expect(revisar(codigo)).toEqual([]);
  });

  it.each([
    ['/* eslint-disable no-console */'],
    ['/* eslint-disable no-console, @typescript-eslint/no-explicit-any */'],
    ['/* eslint-enable no-console */'],
    ['f(); // eslint-disable-line no-console'],
    ['// eslint-disable-next-line no-console -- salida del script\nf();'],
    ['// @ts-expect-error TS6142: módulo JSX\nf();'],
    ['const a = <V>{/* @ts-expect-error tipo */}</V>;'],
    ['/// <reference types="nativewind/types" />'],
    ['const a = /* #__PURE__ */ f();'],
    ['#!/usr/bin/env node\nf();'],
  ])('deja pasar la directiva %s', (codigo) => {
    expect(revisar(codigo)).toEqual([]);
  });

  it.each(['a.js', 'a.mjs', 'a.cjs', 'a.jsx'])(
    'deja pasar @type en %s',
    (archivo) => {
      const codigo =
        "/** @type {import('tailwindcss').Config} */\nconst a = {};";
      expect(revisar(codigo, archivo)).toEqual([]);
      expect(
        revisar('/** @type {string} el nombre */\nconst a = 1;', archivo),
      ).toHaveLength(1);
    },
  );

  it.each([
    ['/* eslint-disable */'],
    ['/* eslint-disable -- por ahora */'],
    ['f(); // eslint-disable-line'],
    ['// eslint-disable-next-line\nf();'],
    ['/* eslint-disable destrabe/sin-comentarios */'],
    ['/* eslint-disable no-console, destrabe/sin-comentarios -- temporal */'],
    ['// eslint-disable-next-line destrabe/sin-comentarios\nf();'],
    ['/* eslint destrabe/sin-comentarios: "off" */'],
    ['/* eslint "destrabe/sin-comentarios": 0 */'],
  ])('marca como prohibida la directiva %s', (codigo) => {
    const mensajes = revisar(codigo);
    expect(mensajes.map((m) => m.messageId)).toEqual(['directivaProhibida']);
  });
});
