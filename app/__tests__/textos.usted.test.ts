import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { problems } from './helpers/textos';

const ROOT = join(__dirname, '../..');

function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(join(dir, e.name))
      : [relative(ROOT, join(ROOT, dir, e.name))],
  );
}
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

function codeTexts(file: string): string[] {
  const source = ts.createSourceFile(
    file,
    read(file),
    ts.ScriptTarget.Latest,
    true,
  );
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (
      ts.isStringLiteralLike(node) ||
      ts.isJsxText(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddleOrTemplateTail(node)
    ) {
      found.push(node.text.replace(/\s+/g, ' ').trim());
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function jsonTexts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  return Object.values((value ?? {}) as object).flatMap(jsonTexts);
}

const EXCEPTIONS: Record<string, string[]> = {
  'app/src/lib/inputErrors.ts': ['Marca y línea (máximo 60 caracteres)'],
  'app/src/screens/client/NewServiceScreen.tsx': [
    'Marca y línea *',
    'Marca y línea',
  ],
  'app/src/navigation/OnboardingStack.tsx': ['Tu rol'],
  'app/src/screens/onboarding/RolePickerScreen.tsx': [
    'Tu rol',
    'Vas a operar como',
    'Para comenzar, completa tu perfil de operador con los datos de tu vehículo.',
  ],
};

const found = (file: string, texts: string[]) =>
  texts
    .filter((text) => !EXCEPTIONS[file]?.includes(text))
    .flatMap((text) => problems(text).map((word) => `${word} → ${text}`));

describe('la guardia reconoce', () => {
  it.each([
    'Tu sesión expiró.',
    'No tienes permiso.',
    'No encontramos lo que buscas.',
    'Revísala antes de aceptar.',
    'Inténtalo más tarde',
    'Sin red. Inicia sesión de nuevo.',
    'Te avisamos.',
    'Si eres operador',
    'Transfer',
    'Patente del vehículo',
    'Ofertas recibidas',
  ])('"%s"', (text) => {
    expect(problems(text)).not.toEqual([]);
  });

  it.each([
    'Su sesión expiró. Inicie sesión de nuevo.',
    'Revísela antes de aceptar.',
    'El operador completa el servicio cuando el pago esté confirmado.',
    'Destrabe envía la invitación al celular con el que usted entró.',
    'Destrabe retiene una comisión y transfiere el resto al operador.',
    'TRANSFER',
  ])('y deja pasar "%s"', (text) => {
    expect(problems(text)).toEqual([]);
  });
});

describe('textos en usted y con el vocabulario del Design', () => {
  const code = ['app/src', 'shared/src', 'backend/src']
    .flatMap(files)
    .filter((file) => /\.tsx?$/.test(file));

  it.each(code)('%s', (file) => {
    expect(found(file, codeTexts(file))).toEqual([]);
  });

  it('el permiso de ubicación (app.json)', () => {
    const config = JSON.parse(read('app/app.json')) as unknown;
    expect(found('app/app.json', jsonTexts(config))).toEqual([]);
  });

  it('los permisos de la cámara y de las fotos (app.json) están en español', () => {
    const { plugins } = (
      JSON.parse(read('app/app.json')) as { expo: { plugins: unknown[] } }
    ).expo;
    const entry = plugins.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-image-picker',
    ) as [string, Record<string, unknown>] | undefined;
    expect(entry?.[1]).toMatchObject({
      cameraPermission: expect.stringMatching(/cámara.*vehículo/),
      photosPermission: expect.stringMatching(/fotos.*vehículo/),
      microphonePermission: false,
    });
  });

  it.each(files('docs/legal'))('%s', (file) => {
    expect(found(file, read(file).split('\n'))).toEqual([]);
  });
});
