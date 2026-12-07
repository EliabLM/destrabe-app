import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const raiz = resolve(__dirname, '../..');
const leer = (ruta: string) => readFileSync(resolve(raiz, ruta), 'utf8');

describe('TypeScript unificado y expo-doctor en CI (#37)', () => {
  it('package-lock.json tiene una sola versión de typescript', () => {
    const lock = JSON.parse(leer('package-lock.json')) as {
      packages: Record<string, { version?: string }>;
    };
    const versiones = new Set(
      Object.entries(lock.packages)
        .filter(([ruta]) => /(^|\/)node_modules\/typescript$/.test(ruta))
        .map(([, paquete]) => paquete.version),
    );
    expect([...versiones]).toHaveLength(1);
  });

  it('el job «Checks rápidos» ejecuta expo-doctor', () => {
    const ci = leer('.github/workflows/ci.yml');
    const checks = ci.slice(ci.indexOf('  checks:'), ci.indexOf('\n  db:'));
    expect(checks).toContain('- run: npm run doctor -w @destrabe/app');
  });
});
