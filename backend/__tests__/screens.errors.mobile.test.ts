import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../../app/src');

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
  );
}
const read = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe('pantallas: errores en español (REQ-ES-006)', () => {
  const targets = [
    ...files(join(SRC, 'screens')),
    join(SRC, 'lib/servicesPager.ts'),
  ];
  it.each(targets)('%s no muestra err.message ni data.message', (file) => {
    const code = readFileSync(file, 'utf8');
    expect(code).not.toMatch(/\b(err|error|e)\??\.message\b/);
    expect(code).not.toMatch(/data\??\.message/);
  });
});

describe('pantallas: sesión y ADMIN', () => {
  it('Cuenta ofrece "Cerrar sesión" con logout', () => {
    const code = read('screens/AccountScreen.tsx');
    expect(code).toContain('Cerrar sesión');
    expect(code).toMatch(/\.logout\(\)/);
  });
  it('RootStack muestra Sin conexión con Reintentar y el aviso de ADMIN', () => {
    const root = read('navigation/RootStack.tsx');
    expect(root).toContain('sessionError');
    expect(root).toContain("'ADMIN'");
    expect(read('screens/OfflineScreen.tsx')).toContain('Reintentar');
    expect(read('screens/OfflineScreen.tsx')).toContain('Cerrar sesión');
    expect(read('screens/AdminScreen.tsx')).toContain(
      'Use el panel de administración',
    );
  });
  it('CodeScreen reenvía el código con cuenta atrás', () => {
    const code = read('screens/auth/CodeScreen.tsx');
    expect(code).toContain('resendSecondsLeft');
    expect(code).toContain('Reenviar código');
  });
});
