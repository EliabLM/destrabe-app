import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SERVICE_DESCRIPTION_MAX_LENGTH } from '@destrabe/shared';
import {
  descriptionError,
  keyboardAvoidingBehavior,
} from '../../app/src/lib/keyboard';

const SRC = join(__dirname, '../../app/src');

describe('teclado en formularios (REQ-KB-001)', () => {
  it('usa padding en Android, donde edge-to-edge no redimensiona', () => {
    expect(keyboardAvoidingBehavior).toHaveLength(0);
    expect(keyboardAvoidingBehavior()).toBe('padding');
  });
  it('usa padding en iOS', () => {
    expect(keyboardAvoidingBehavior()).toBe('padding');
  });
  it.each([
    'screens/client/NewServiceScreen.tsx',
    'screens/onboarding/OperatorProfileScreen.tsx',
  ])('%s descuenta el header nativo del stack', (rel) => {
    const code = readFileSync(join(SRC, rel), 'utf8');
    expect(code).toContain(
      "useHeaderHeight } from '@react-navigation/elements'",
    );
    expect(code).toMatch(/keyboardVerticalOffset=\{headerHeight\}/);
  });
  it.each([
    'screens/client/NewServiceScreen.tsx',
    'screens/onboarding/OperatorProfileScreen.tsx',
    'screens/auth/PhoneScreen.tsx',
    'screens/auth/CodeScreen.tsx',
  ])('%s no limita el behavior a iOS', (rel) => {
    const code = readFileSync(join(SRC, rel), 'utf8');
    expect(code).not.toMatch(/'ios'\s*\?\s*'padding'\s*:\s*undefined/);
    expect(code).toContain('keyboardAvoidingBehavior');
  });
});

describe('descripción de Nuevo servicio (REQ-KB-002)', () => {
  it('avisa con más de 500 caracteres e indica cuántos lleva', () => {
    const msg = descriptionError(
      'a'.repeat(SERVICE_DESCRIPTION_MAX_LENGTH + 1),
    );
    expect(msg).toContain('500');
    expect(msg).toContain('501');
  });
  it('no avisa con 500 o menos', () => {
    expect(descriptionError('a'.repeat(500))).toBeNull();
    expect(descriptionError('')).toBeNull();
  });
});

describe('modal de cotización del operador (REQ-KB-003)', () => {
  const code = readFileSync(
    join(SRC, 'screens/operator/NearbyServicesScreen.tsx'),
    'utf8',
  );
  const modal = code.slice(code.indexOf('<Modal'), code.indexOf('</Modal>'));

  it('envuelve el contenido en KeyboardAvoidingView con el helper', () => {
    expect(modal).toContain('<KeyboardAvoidingView');
    expect(modal).toContain('behavior={keyboardAvoidingBehavior()}');
  });
  it('desplaza el formulario con toques que no cierran el teclado', () => {
    expect(modal).toContain('<ScrollView');
    expect(modal).toContain('keyboardShouldPersistTaps="handled"');
  });
  it('no usa header de stack: sin offset', () => {
    expect(code).not.toContain('useHeaderHeight');
  });
});
