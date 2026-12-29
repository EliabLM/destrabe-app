import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const lock = JSON.parse(
  readFileSync(join(__dirname, '..', '..', 'package-lock.json'), 'utf8'),
) as { packages: Record<string, { version?: string }> };

const versiones = (nombre: string) =>
  Object.entries(lock.packages)
    .filter(([ruta]) => ruta.endsWith(`node_modules/${nombre}`))
    .map(([, paquete]) => paquete.version ?? '');

const anteriores = (nombre: string, minima: string) =>
  versiones(nombre).filter(
    (v) => v.localeCompare(minima, 'en', { numeric: true }) < 0,
  );

describe('versiones con avisos de seguridad corregidos (#188)', () => {
  it.each([
    ['cross-spawn', '7.1.1'],
    ['terser', '5.51.3'],
  ])('toda copia de %s es %s o posterior', (nombre, minima) => {
    expect(versiones(nombre)).not.toEqual([]);
    expect(anteriores(nombre, minima)).toEqual([]);
  });
});

describe('effect sin el aviso GHSA-7589-6fvf-x4pw (#208)', () => {
  it('toda copia es 3.22.1 o posterior', () => {
    expect(versiones('effect')).not.toEqual([]);
    expect(anteriores('effect', '3.22.1')).toEqual([]);
  });

  it('toda copia es de la serie 3', () => {
    expect(versiones('effect')).not.toEqual([]);
    expect(versiones('effect').filter((v) => !v.startsWith('3.'))).toEqual([]);
  });
});

describe('semver sin el aviso GHSA-rfgr-cjwv-66j6 (#210)', () => {
  it('la copia de la raíz es de la serie 7', () => {
    expect(lock.packages['node_modules/semver']?.version).toMatch(/^7\./);
  });

  it('toda copia de la serie 7 es 7.8.6 o posterior', () => {
    expect(
      anteriores('semver', '7.8.6').filter((v) => v.startsWith('7.')),
    ).toEqual([]);
  });
});

describe('mysql2 sin el aviso GHSA-f763-mv98-7rv9 (#315)', () => {
  it('toda copia es 3.25.0 o posterior', () => {
    expect(versiones('mysql2')).not.toEqual([]);
    expect(anteriores('mysql2', '3.25.0')).toEqual([]);
  });

  it('toda copia es de la serie 3', () => {
    expect(versiones('mysql2').filter((v) => !v.startsWith('3.'))).toEqual([]);
  });
});

describe('domutils y css-what sin avisos (#316)', () => {
  it('toda copia de domutils es 4.1.0 o posterior', () => {
    expect(versiones('domutils')).not.toEqual([]);
    expect(anteriores('domutils', '4.1.0')).toEqual([]);
  });

  it('toda copia de css-what es 8.1.0 o posterior', () => {
    expect(versiones('css-what')).not.toEqual([]);
    expect(anteriores('css-what', '8.1.0')).toEqual([]);
  });
});
