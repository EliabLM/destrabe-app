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
