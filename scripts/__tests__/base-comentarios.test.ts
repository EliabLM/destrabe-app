import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const raiz = resolve(__dirname, '../..');
const BASE = 'eslint-suppressions.json';
const REGLA = 'destrabe/sin-comentarios';
let repo: string;

const git = (...args: string[]) =>
  execFileSync(
    'git',
    ['-c', 'user.name=Prueba', '-c', 'user.email=prueba@example.com', ...args],
    { cwd: repo, encoding: 'utf8', stdio: 'pipe' },
  );

function escribir(ruta: string, contenido: string) {
  mkdirSync(dirname(join(repo, ruta)), { recursive: true });
  writeFileSync(join(repo, ruta), contenido);
}

function npm(args: string[], carpeta = '.') {
  const r = spawnSync('npm', ['run', '--silent', ...args], {
    cwd: join(repo, carpeta),
    encoding: 'utf8',
  });
  return { codigo: r.status, salida: r.stdout + r.stderr };
}

const lint = (carpeta = '.') => npm(['lint'], carpeta);
const control = (ref = 'main') => npm(['lint:comentarios', '--', ref]);
const leerBase = () => JSON.parse(readFileSync(join(repo, BASE), 'utf8'));
const escribirBase = (base: unknown) => escribir(BASE, JSON.stringify(base));

beforeAll(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), 'lint-comentarios-')));
  for (const ruta of [
    'package.json',
    'app/package.json',
    'eslint.config.mjs',
    'scripts/eslint',
    'scripts/base-comentarios.mjs',
  ]) {
    cpSync(join(raiz, ruta), join(repo, ruta), { recursive: true });
  }
  symlinkSync(join(raiz, 'node_modules'), join(repo, 'node_modules'));
  escribir('.gitignore', 'node_modules\n');
  escribir('app/src/a.tsx', '// uno\nexport const a = <T>{/* dos */}</T>;\n');
  escribir('backend/src/b.ts', '// tres\nexport const b = 1;\n');
  escribir('shared/src/c.ts', "export const c = 'https://posagil.com';\n");
  escribirBase({
    'app/src/a.tsx': { [REGLA]: { count: 2 } },
    'backend/src/b.ts': { [REGLA]: { count: 1 } },
  });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-qm', 'base');
});

afterAll(() => rmSync(repo, { recursive: true, force: true }));

beforeEach(() => {
  git('checkout', '-q', '-f', 'main');
  git('clean', '-qfd');
});

describe('lint con la base de comentarios', { timeout: 60_000 }, () => {
  it('pasa con la base al día, desde la raíz y desde app', () => {
    expect(lint()).toEqual({ codigo: 0, salida: '' });
    expect(lint('app')).toEqual({ codigo: 0, salida: '' });
  });

  it('un comentario nuevo falla en cada paquete y da igual desde app', () => {
    const nuevos = {
      'app/src/a.tsx': '// uno\n// dos\n// tres\nexport const a = 1;\n',
      'app/src/nuevo.tsx': 'export {}; // nuevo\n',
      'app/src/jsx.tsx': 'export const n = <T>{/* nuevo */}</T>;\n',
      'backend/src/nuevo.ts': 'export {}; // nuevo\n',
      'shared/src/nuevo.ts': 'export {}; // nuevo\n',
      'scripts/nuevo.mjs': 'export {}; // nuevo\n',
    };
    for (const [ruta, codigo] of Object.entries(nuevos)) escribir(ruta, codigo);

    const todo = lint();
    expect(todo.codigo).toBe(1);
    expect(todo.salida).toContain(REGLA);
    for (const ruta of Object.keys(nuevos)) {
      expect(todo.salida).toContain(join(repo, ruta));
    }

    for (const carpeta of ['backend', 'shared', 'scripts']) {
      git('clean', '-qfd', carpeta);
    }
    const soloApp = lint();
    expect(soloApp.codigo).toBe(1);
    expect(lint('app')).toEqual(soloApp);
  });

  it('borrar un comentario obliga a bajar la base', () => {
    escribir('app/src/a.tsx', '// uno\nexport const a = 1;\n');
    expect(lint().codigo).not.toBe(0);
    expect(lint('app').codigo).not.toBe(0);
    expect(control().codigo).toBe(1);

    expect(npm(['lint:bajar-base']).codigo).toBe(0);
    expect(leerBase()['app/src/a.tsx'][REGLA].count).toBe(1);
    expect(lint().codigo).toBe(0);
    expect(control().codigo).toBe(0);
  });

  it('no revisa el código generado', () => {
    escribir('backend/prisma/generated/cliente.ts', 'export {}; // gen\n');
    escribir('backend/dist/b.js', 'exports.b = 1; // gen\n');
    expect(lint().codigo).toBe(0);
    expect(control().codigo).toBe(0);
  });
});

describe('control de la base en el CI', { timeout: 60_000 }, () => {
  it('pasa si el total no sube y dice cuántos quedan', () => {
    const r = control();
    expect(r.codigo).toBe(0);
    expect(r.salida).toContain('3');
  });

  it('falla si la base sube frente a la referencia', () => {
    escribir('shared/src/c.ts', 'export const c = 1; // nuevo\n');
    escribirBase({
      ...leerBase(),
      'shared/src/c.ts': { [REGLA]: { count: 1 } },
    });
    expect(lint().codigo).toBe(0);
    const r = control();
    expect(r.codigo).toBe(1);
    expect(r.salida).toContain('de 3 a 4');
  });

  it('compara con el commit anterior, como en el push a main', () => {
    git('checkout', '-q', '--detach');
    escribir('shared/src/c.ts', 'export const c = 1; // nuevo\n');
    escribirBase({
      ...leerBase(),
      'shared/src/c.ts': { [REGLA]: { count: 1 } },
    });
    git('commit', '-qam', 'sube');
    expect(control('HEAD').codigo).toBe(0);
    expect(control('HEAD^1').codigo).toBe(1);
  });

  it('un conteo negativo no compensa una subida', () => {
    escribir('shared/src/c.ts', 'export const c = 1; // nuevo\n');
    escribirBase({
      ...leerBase(),
      'shared/src/c.ts': { [REGLA]: { count: 1 } },
      'shared/src/x.ts': { [REGLA]: { count: -1 } },
    });
    expect(control().codigo).toBe(1);
  });

  it('falla al apagar el lint completo o esta regla en un archivo', () => {
    const apagados = {
      'shared/src/global.ts': '/* eslint-disable */\nexport {}; // x\n',
      'shared/src/linea.ts': 'export {}; // eslint-disable-line\n',
      'shared/src/nombre.ts': `/* eslint-disable ${REGLA} */\nexport {}; // x\n`,
      'shared/src/config.ts': `/* eslint ${REGLA}: "off" */\nexport {}; // x\n`,
    };
    for (const [ruta, codigo] of Object.entries(apagados)) {
      escribir(ruta, codigo);
    }
    const r = control();
    expect(r.codigo).toBe(1);
    for (const ruta of Object.keys(apagados)) {
      expect(r.salida).toContain(`${ruta}:1 `);
    }
  });

  it('falla con una directiva prohibida aunque esté en la base', () => {
    escribir('backend/src/b.ts', '/* eslint-disable */\nexport const b = 1;\n');
    const r = control();
    expect(r.codigo).toBe(1);
    expect(r.salida).toContain('backend/src/b.ts:1');
  });

  it.each([
    ['off', "{ rules: { 'destrabe/sin-comentarios': 'off' } }"],
    ['ignores', "{ ignores: ['shared/**'] }"],
  ])('falla si la configuración apaga la regla con %s', (_caso, bloque) => {
    escribir('shared/src/n.ts', 'export {}; // nuevo\n');
    const ruta = 'eslint.config.mjs';
    const config = readFileSync(join(repo, ruta), 'utf8');
    escribir(ruta, config.replace(/\n\);\s*$/, `\n  ${bloque},\n);\n`));
    const r = control();
    expect(r.codigo).toBe(1);
    expect(r.salida).toContain('shared/src/n.ts');
  });

  it('falla si la base nombra un archivo borrado, hasta que se baja', () => {
    rmSync(join(repo, 'backend/src/b.ts'));
    expect(control().codigo).toBe(1);
    expect(npm(['lint:bajar-base']).codigo).toBe(0);
    expect(control().codigo).toBe(0);
  });

  it('falla si falta la base', () => {
    rmSync(join(repo, BASE));
    expect(control().codigo).toBe(1);
  });

  it('falla si la referencia no existe', () => {
    expect(control('no-existe').codigo).toBe(1);
  });

  it('no compara el total si la referencia aún no tiene base', () => {
    git('checkout', '-q', '--detach');
    git('rm', '-q', '--cached', BASE);
    git('commit', '-qm', 'sin base');
    git('tag', '-f', 'sin-base');
    expect(control('sin-base').codigo).toBe(0);
  });
});

describe('CI', () => {
  const ci = readFileSync(join(raiz, '.github/workflows/ci.yml'), 'utf8');
  const checks = ci.slice(ci.indexOf('  checks:'), ci.indexOf('\n  db:'));

  it('el job requerido corre el lint y el control de la base', () => {
    expect(checks).toContain('name: Checks rápidos');
    expect(checks).toContain('- run: npm run lint\n');
    expect(checks).toContain('npm run lint:comentarios -- FETCH_HEAD');
  });

  it('compara con main en el PR y con el commit anterior en el push', () => {
    expect(checks).toContain(
      "REF_BASE: ${{ github.event_name == 'push' && github.event.before || 'main' }}",
    );
  });
});
