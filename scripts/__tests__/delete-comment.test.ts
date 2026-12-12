import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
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

type Comentario = {
  archivo: string;
  linea: number;
  texto: string;
  categoria: string;
  destino: string[];
  queda?: boolean;
};

const raiz = resolve(__dirname, '../..');
const CLI = '.claude/skills/delete-comment/scripts/comentarios.mjs';
const LISTA = '.cache/delete-comment.json';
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

const leer = (ruta: string) => readFileSync(join(repo, ruta), 'utf8');

function skill(...args: string[]) {
  const r = spawnSync('node', [CLI, ...args], { cwd: repo, encoding: 'utf8' });
  return { codigo: r.status, salida: r.stdout + r.stderr };
}

const leerLista = (): Comentario[] => JSON.parse(leer(LISTA)).comentarios;

function clasificar(cambio: (c: Comentario) => Partial<Comentario>) {
  const lista = JSON.parse(leer(LISTA));
  lista.comentarios = lista.comentarios.map((c: Comentario) => ({
    ...c,
    ...cambio(c),
  }));
  escribir(LISTA, JSON.stringify(lista));
}

const SERVICIO = `/**
 * Crea el servicio.
 */
export function crear(a: number) {
  // suma uno
  return a + 1; // listo
}
`;

const PANTALLA = `export const P = () => (
  <V>
    {/* título */}
    <T>{'// no soy comentario'}</T>
  </V>
);

export function leer() {
  try {
    return f();
  } catch {
    // sin conexión
  }
}
`;

const DIRECTIVA = `// eslint-disable-next-line no-console
console.log(1); // borrar
`;

beforeAll(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), 'delete-comment-')));
  for (const ruta of [
    '.claude/skills/delete-comment/scripts',
    '.prettierrc',
    'scripts/eslint',
  ]) {
    cpSync(join(raiz, ruta), join(repo, ruta), { recursive: true });
  }
  symlinkSync(join(raiz, 'node_modules'), join(repo, 'node_modules'));
  escribir('.gitignore', 'node_modules\n.cache/\n');
  escribir('shared/src/servicio.ts', SERVICIO);
  escribir('shared/src/limpio.ts', "export const u = 'https://a.co';\n");
  escribir('shared/generated/cliente.ts', 'export {}; // generado\n');
  escribir('app/src/P.tsx', PANTALLA);
  escribir('app/src/d.ts', DIRECTIVA);
  escribir('backend/prisma/migrations/1/migration.sql', '-- tabla\n');
  escribir('docs/adr/ADR-009-uno.md', '# ADR-009\n');
  escribir('docs/adr/ADR-010-dos.md', '# ADR-010\n');
  escribir('docs/adr/README.md', '[ADR-009](./ADR-009-uno.md)\n');
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-qm', 'base');
  git('update-ref', 'refs/remotes/origin/main', 'main');
});

afterAll(() => rmSync(repo, { recursive: true, force: true }));

beforeEach(() => {
  git('checkout', '-q', '-f', 'main');
  git('clean', '-qfd');
  rmSync(join(repo, '.cache'), { recursive: true, force: true });
});

describe('inventario', { timeout: 60_000 }, () => {
  it('cuenta los comentarios de una zona y las líneas que se irían', () => {
    const r = skill('inventario', 'shared');
    expect(r.codigo).toBe(0);
    expect(r.salida).toContain('3 comentarios en 1 archivo');
    expect(r.salida).toContain('4 líneas');
    expect(leerLista().map((c) => [c.archivo, c.linea])).toEqual([
      ['shared/src/servicio.ts', 1],
      ['shared/src/servicio.ts', 5],
      ['shared/src/servicio.ts', 6],
    ]);
  });

  it('sin zona toma todo el repo y deja fuera lo que no se toca', () => {
    expect(skill('inventario').codigo).toBe(0);
    const archivos = new Set(leerLista().map((c) => c.archivo));
    expect([...archivos]).toEqual([
      'app/src/P.tsx',
      'app/src/d.ts',
      'shared/src/servicio.ts',
    ]);
    expect(leerLista().map((c) => c.texto)).not.toContainEqual(
      expect.stringContaining('eslint-disable'),
    );
  });

  it('falla si la zona no tiene código', () => {
    for (const zona of ['no-existe', 'backend', 'shared/generated']) {
      const r = skill('inventario', zona);
      expect(r.codigo).toBe(1);
      expect(r.salida).toContain(zona);
    }
  });

  it('no pisa una lista ya clasificada', () => {
    skill('inventario', 'shared');
    clasificar(() => ({ categoria: 'Tautology' }));
    const antes = leer(LISTA);
    expect(skill('inventario', 'shared').codigo).toBe(1);
    expect(leer(LISTA)).toBe(antes);
  });
});

describe('borrar', { timeout: 60_000 }, () => {
  it.each([
    ['sin categoría', {}],
    ['con una categoría que no existe', { categoria: 'Otra' }],
    ['Excuse sin issue', { categoria: 'Excuse', destino: ['ADR-009'] }],
    ['Decision Record sin ADR', { categoria: 'Decision Record' }],
  ])('no borra nada si hay un comentario %s', (_caso, cambio) => {
    skill('inventario', 'shared');
    clasificar((c) => (c.linea === 5 ? cambio : { categoria: 'Tautology' }));
    const r = skill('borrar');
    expect(r.codigo).toBe(1);
    expect(r.salida).toContain('shared/src/servicio.ts:5');
    expect(leer('shared/src/servicio.ts')).toBe(SERVICIO);
  });

  it('borra los comentarios y deja las directivas y el catch vacío', () => {
    skill('inventario');
    expect(leerLista().filter((c) => c.queda)).toHaveLength(1);
    clasificar((c) =>
      c.queda
        ? { categoria: 'Excuse', destino: ['#7'] }
        : { categoria: 'Tautology' },
    );
    expect(skill('borrar')).toMatchObject({ codigo: 0 });
    expect(leer('shared/src/servicio.ts')).toBe(
      'export function crear(a: number) {\n  return a + 1;\n}\n',
    );
    expect(leer('app/src/P.tsx')).toBe(
      PANTALLA.replace('    {/* título */}\n', ''),
    );
    expect(leer('app/src/d.ts')).toBe(DIRECTIVA.replace(' // borrar', ''));
    expect(skill('comprobar').codigo).toBe(0);
  });

  it('no toca un archivo si al borrar cambia el código', () => {
    const codigo = 'export const a = <T>uno {/* dos */} tres</T>;\n';
    escribir('app/src/T.tsx', codigo);
    skill('inventario', 'app/src/T.tsx');
    clasificar(() => ({ categoria: 'Tautology' }));
    const r = skill('borrar');
    expect(r.codigo).toBe(1);
    expect(r.salida).toContain('app/src/T.tsx');
    expect(leer('app/src/T.tsx')).toBe(codigo);
  });

  it('falla si el archivo cambió después del inventario', () => {
    skill('inventario', 'shared');
    clasificar(() => ({ categoria: 'Tautology' }));
    const otro = `// nuevo\n${SERVICIO}`;
    escribir('shared/src/servicio.ts', otro);
    expect(skill('borrar').codigo).toBe(1);
    expect(leer('shared/src/servicio.ts')).toBe(otro);
  });
});

describe('comprobar', { timeout: 60_000 }, () => {
  const sinComentarios =
    'export function crear(a: number) {\n  return a + 1;\n}\n';

  it('pasa con comentarios quitados, ADR y la base', () => {
    escribir('shared/src/servicio.ts', sinComentarios);
    escribir('docs/adr/ADR-011-tres.md', '# ADR-011\n');
    escribir('eslint-suppressions.json', '{}\n');
    const r = skill('comprobar');
    expect(r).toMatchObject({ codigo: 0 });
    expect(r.salida).toContain('1 archivo');
  });

  it('falla si cambia una línea, con o sin commit', () => {
    escribir('shared/src/servicio.ts', sinComentarios.replace('+ 1', '+ 2'));
    expect(skill('comprobar').codigo).toBe(1);
    git('checkout', '-q', '-b', 'rama');
    git('commit', '-qam', 'cambio');
    const r = skill('comprobar', '--base', 'main');
    expect(r.codigo).toBe(1);
    expect(r.salida).toContain('shared/src/servicio.ts');
    git('checkout', '-q', 'main');
    git('branch', '-qD', 'rama');
  });

  it.each([
    ['una migración', 'backend/prisma/migrations/1/migration.sql'],
    ['código generado', 'shared/generated/cliente.ts'],
    ['un archivo nuevo', 'shared/src/nuevo.ts'],
  ])('falla si cambia %s', (_caso, ruta) => {
    escribir(ruta, '\n');
    const r = skill('comprobar');
    expect(r.codigo).toBe(1);
    expect(r.salida).toContain(ruta);
  });

  it('falla si se borra un archivo', () => {
    rmSync(join(repo, 'shared/src/limpio.ts'));
    const r = skill('comprobar');
    expect(r.codigo).toBe(1);
    expect(r.salida).toContain('shared/src/limpio.ts');
  });

  it('con zona solo mira esa zona', () => {
    escribir('scripts/eslint/otro.mjs', 'export const a = 1;\n');
    expect(skill('comprobar').codigo).toBe(1);
    expect(skill('comprobar', 'shared').codigo).toBe(0);
  });

  it('falla si la referencia no existe', () => {
    const r = skill('comprobar', '--base', 'no-existe');
    expect(r.codigo).toBe(1);
    expect(r.salida).toContain('no-existe');
  });
});

describe('resumen', { timeout: 60_000 }, () => {
  const preparar = (adr: string) => {
    skill('inventario', 'shared');
    clasificar((c) => {
      if (c.linea === 1)
        return { categoria: 'Decision Record', destino: [adr] };
      if (c.linea === 5) return { categoria: 'Excuse', destino: ['#7'] };
      return { categoria: 'Tautology' };
    });
    skill('borrar');
  };

  it('cuenta por categoría y nombra issues, ADR y líneas', () => {
    preparar('ADR-009');
    const r = skill('resumen');
    expect(r.codigo).toBe(0);
    for (const texto of [
      /Tautology +\| +1 /,
      /Stale +\| +0 /,
      /Excuse +\| +1 /,
      /Decision Record +\| +1 /,
      /Total +\| +3 /,
      /#7/,
      /ADR-009/,
      /Líneas borradas: 4/,
    ]) {
      expect(r.salida).toMatch(texto);
    }
  });

  it('falla si el ADR no existe o no está en el índice', () => {
    for (const adr of ['ADR-099', 'ADR-010']) {
      git('checkout', '-q', '-f', 'main');
      rmSync(join(repo, '.cache'), { recursive: true, force: true });
      preparar(adr);
      const r = skill('resumen');
      expect(r.codigo).toBe(1);
      expect(r.salida).toContain(adr);
    }
  });
});

it('un comando que no existe explica el uso', () => {
  expect(existsSync(join(repo, LISTA))).toBe(false);
  const r = skill('otro');
  expect(r.codigo).toBe(1);
  expect(r.salida).toContain('inventario');
});
