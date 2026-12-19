import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { type IncomingMessage, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos
import * as evidencia from '../evidencia.mjs';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TOKEN = 'abc123SECRETO456tokenfirmadoLARGO789';
const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c3VhcmlvIn0.firmaDelTokenXYZ';

let carpeta: string;

beforeEach(() => {
  carpeta = mkdtempSync(join(tmpdir(), 'evidencia-'));
});

afterEach(() => {
  rmSync(carpeta, { recursive: true, force: true });
});

function textos(): string {
  return readdirSync(carpeta, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => readFileSync(join(e.parentPath, e.name), 'utf8'))
    .join('\n');
}

function leerCuerpo(req: IncomingMessage): Promise<string> {
  return new Promise((ok) => {
    let cuerpo = '';
    req.on('data', (c) => (cuerpo += c));
    req.on('end', () => ok(cuerpo));
  });
}

type Visto = { metodo?: string; ruta?: string; auth?: string; cuerpo: string };

async function servidorFalso() {
  const vistos: Visto[] = [];
  const servidor = createServer(async (req, res) => {
    const cuerpo = await leerCuerpo(req);
    vistos.push({
      metodo: req.method,
      ruta: req.url,
      auth: req.headers.authorization,
      cuerpo,
    });
    if (req.url === '/api/auth/phone-number/send-otp') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ message: 'enviado' }));
    } else if (req.url === '/api/auth/phone-number/verify') {
      res.setHeader('content-type', 'application/json');
      res.setHeader('set-auth-token', TOKEN);
      res.end(JSON.stringify({ status: true, token: JWT, user: { id: 'u1' } }));
    } else if (req.url === '/api/me') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ id: 'u1', accessToken: TOKEN }));
    } else {
      res.statusCode = 404;
      res.end('no existe');
    }
  });
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
  const { port } = servidor.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    vistos,
    cerrar: () => new Promise((ok) => servidor.close(ok)),
  };
}

describe('tapar', () => {
  it('tapa Bearer y JWT dentro de un texto', () => {
    const salida = evidencia.tapar(`va Bearer ${TOKEN} y ${JWT} fin`);
    expect(salida).not.toContain(TOKEN);
    expect(salida).not.toContain('eyJ');
    expect(salida).toContain('[TAPADO]');
  });

  it('tapa el valor de las claves de token y de código, a cualquier hondura', () => {
    const salida = evidencia.tapar({
      token: 'a',
      user: {
        accessToken: 'b',
        refreshToken: 'c',
        idToken: 'd',
        nombre: 'Ana',
      },
      lista: [{ code: '123456' }],
    });
    expect(salida).toEqual({
      token: '[TAPADO]',
      user: {
        accessToken: '[TAPADO]',
        refreshToken: '[TAPADO]',
        idToken: '[TAPADO]',
        nombre: 'Ana',
      },
      lista: [{ code: '[TAPADO]' }],
    });
  });

  it('renombra las claves que nombran contraseñas, secretos, cookies o autorización', () => {
    const salida = JSON.stringify(
      evidencia.tapar({
        password: 'x',
        clientSecret: 'y',
        cookie: 'z',
        authorization: 'w',
        apiKey: 'v',
      }),
    );
    expect(salida).not.toMatch(/password|secret|cookie|authorization|apikey/i);
    expect(salida).toContain('campo-tapado');
  });

  it('deja intacto lo que no es sensible', () => {
    expect(evidencia.tapar({ status: 'PENDING', n: 3 })).toEqual({
      status: 'PENDING',
      n: 3,
    });
  });
});

describe('nombres', () => {
  it('la captura dice pantalla y tamaño', () => {
    expect(evidencia.nombreCaptura('Legal Privacidad', 'laptop')).toBe(
      'legal-privacidad-laptop-1366.png',
    );
    expect(evidencia.nombreCaptura('inicio', 'celular')).toBe(
      'inicio-celular-390.png',
    );
  });

  it('la llamada lleva su número, método y ruta', () => {
    expect(evidencia.nombreLlamada(1, 'GET', '/health/live')).toBe(
      '01-GET-health-live.txt',
    );
    expect(evidencia.nombreLlamada(12, 'post', '/api/me?x=1')).toBe(
      '12-POST-api-me-x-1.txt',
    );
  });

  it('los tamaños son los de Qa', () => {
    expect(evidencia.TAMANOS).toEqual([
      { nombre: 'laptop', ancho: 1366, alto: 768 },
      { nombre: 'celular', ancho: 390, alto: 844 },
    ]);
  });
});

describe('llamar y entrar', () => {
  it('guarda cada llamada con método, ruta, estado y respuesta', async () => {
    const api = await servidorFalso();
    try {
      const ev = evidencia.crearEvidencia({ url: api.url, carpeta });
      const r = await ev.llamar('GET', '/nada');
      expect(r.status).toBe(404);
      const archivo = readFileSync(join(carpeta, '01-GET-nada.txt'), 'utf8');
      expect(archivo).toContain('GET /nada');
      expect(archivo).toContain('Estado: 404');
      expect(archivo).toContain('no existe');
    } finally {
      await api.cerrar();
    }
  });

  it('entra con el código de prueba y no deja el token en ningún archivo ni en el resultado', async () => {
    const api = await servidorFalso();
    try {
      const ev = evidencia.crearEvidencia({
        url: api.url,
        carpeta,
        terminos: '2026-12-06',
      });
      const sesion = await ev.entrar('+573000000001');
      expect(JSON.stringify(sesion)).not.toContain(TOKEN);
      expect(JSON.stringify(sesion)).not.toContain(JWT);

      const verificacion = JSON.parse(
        api.vistos.find((v) => v.ruta === '/api/auth/phone-number/verify')!
          .cuerpo,
      );
      expect(verificacion).toEqual({
        phoneNumber: '+573000000001',
        code: '123456',
        acceptedTermsVersion: '2026-12-06',
      });

      await ev.llamar('GET', '/api/me');
      expect(api.vistos.at(-1)?.auth).toBe(`Bearer ${TOKEN}`);

      const todo = textos();
      expect(todo).not.toContain(TOKEN);
      expect(todo).not.toContain(JWT);
      expect(todo).not.toContain('123456');
      expect(todo).toContain('[TAPADO]');
      expect(todo).not.toMatch(/authorization:|bearer |set-cookie|cookie:/i);
      expect(readdirSync(carpeta).sort()).toEqual([
        '01-POST-api-auth-phone-number-send-otp.txt',
        '02-POST-api-auth-phone-number-verify.txt',
        '03-GET-api-me.txt',
      ]);
    } finally {
      await api.cerrar();
    }
  });

  it('deja a la vista el código de error recibido y tapa el código enviado', async () => {
    const ev = evidencia.crearEvidencia({
      url: 'http://127.0.0.1:1',
      carpeta,
      fetch: async () =>
        new Response(JSON.stringify({ error: 'x', code: 'UNAUTHORIZED' }), {
          status: 401,
        }),
    });
    await ev.llamar('POST', '/algo', { code: '123456' });
    const texto = readFileSync(join(carpeta, '01-POST-algo.txt'), 'utf8');
    expect(texto).toContain('UNAUTHORIZED');
    expect(texto).not.toContain('123456');
  });

  it('falla con un mensaje claro si el ingreso no devuelve sesión', async () => {
    const ev = evidencia.crearEvidencia({
      url: 'http://127.0.0.1:1',
      carpeta,
      fetch: async () => new Response('{}', { status: 400 }),
    });
    await expect(ev.entrar('+573000000009')).rejects.toThrow(
      /no se pudo entrar/i,
    );
  });
});

describe('carpeta de evidencia', () => {
  it('git la ignora', () => {
    const salida = execFileSync(
      'git',
      ['check-ignore', '.verificar/evidencia/antes/01-GET-health.txt'],
      { cwd: raiz, encoding: 'utf8' },
    );
    expect(salida).toContain('.verificar/evidencia');
    expect(evidencia.CARPETA_EVIDENCIA).toBe('.verificar/evidencia');
  });
});

describe('validarConsulta', () => {
  it.each([
    'select 1',
    'SELECT id, status FROM "ServiceRequest" ORDER BY id;',
    'with a as (select 1 as n) select n from a',
  ])('acepta %s', (sql) => {
    expect(evidencia.validarConsulta(sql)).not.toMatch(/;$/);
  });

  it.each([
    '',
    'insert into x values (1)',
    'update "User" set name = \'x\'',
    'delete from "User"',
    'drop table "User"',
    'select 1; drop table "User"',
    'with a as (delete from "User" returning id) select * from a',
    'select 1 -- y borra',
    'select /* x */ 1',
    'select pg_sleep(1)',
    'copy "User" to program \'ls\'',
  ])('rechaza %j', (sql) => {
    expect(() => evidencia.validarConsulta(sql)).toThrow(/solo lectura|vacía/i);
  });
});

describe('consultar', () => {
  const url = 'postgresql://destrabe:clave@localhost:5432/destrabe_db';

  it('corre en modo solo lectura y guarda la consulta con su resultado, sin la dirección de la base', async () => {
    const llamadas: { args: string[]; env: Record<string, string> }[] = [];
    const ruta = await evidencia.consultar({
      sql: 'select id, status from "ServiceRequest";',
      nombre: 'solicitudes',
      carpeta,
      databaseUrl: url,
      ejecutar: (args: string[], env: Record<string, string>) => {
        llamadas.push({ args, env });
        return ' id | status\n----+--------\n  1 | PENDING\n(1 row)\n';
      },
    });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]?.env.PGOPTIONS).toContain(
      'default_transaction_read_only=on',
    );
    expect(llamadas[0]?.args).toContain(url);
    expect(ruta).toBe(join(carpeta, 'consulta-solicitudes.txt'));
    const texto = readFileSync(ruta, 'utf8');
    expect(texto).toContain('select id, status from "ServiceRequest"');
    expect(texto).toContain('PENDING');
    expect(texto).not.toContain('clave');
    expect(texto).not.toContain('localhost');
  });

  it('quita el parámetro schema de Prisma, que psql no entiende', async () => {
    const recibidos: string[][] = [];
    await evidencia.consultar({
      sql: 'select 1',
      nombre: 's',
      carpeta,
      databaseUrl: `${url}?schema=public&sslmode=disable`,
      ejecutar: (args: string[]) => {
        recibidos.push(args);
        return '1';
      },
    });
    expect(recibidos[0]?.[0]).toBe(`${url}?sslmode=disable`);
  });

  it('tapa los tokens que aparezcan en el resultado', async () => {
    const ruta = await evidencia.consultar({
      sql: 'select 1',
      nombre: 't',
      carpeta,
      databaseUrl: url,
      ejecutar: () => ` x\n---\n Bearer ${TOKEN}\n ${JWT}\n`,
    });
    const texto = readFileSync(ruta, 'utf8');
    expect(texto).not.toContain(TOKEN);
    expect(texto).not.toContain('eyJ');
  });

  it('no toca una base que no es local ni corre una consulta de escritura', async () => {
    let corrio = false;
    const ejecutar = () => {
      corrio = true;
      return '';
    };
    await expect(
      evidencia.consultar({
        sql: 'select 1',
        nombre: 'x',
        carpeta,
        databaseUrl: 'postgresql://u:p@db.interna:5432/x',
        ejecutar,
      }),
    ).rejects.toThrow(/local/i);
    await expect(
      evidencia.consultar({
        sql: 'delete from "User"',
        nombre: 'x',
        carpeta,
        databaseUrl: url,
        ejecutar,
      }),
    ).rejects.toThrow(/solo lectura/i);
    expect(corrio).toBe(false);
  });

  it('usa un nombre seguro para el archivo', async () => {
    const ruta = await evidencia.consultar({
      sql: 'select 1',
      nombre: '../../Fuera de la carpeta',
      carpeta,
      databaseUrl: url,
      ejecutar: () => '1',
    });
    expect(dirname(ruta)).toBe(carpeta);
  });
});

function playwrightFalso(opciones: { falla?: boolean } = {}) {
  const eventos: string[] = [];
  const viewports: { width: number; height: number }[] = [];
  const pagina = {
    goto: async (url: string) => {
      eventos.push(`goto ${url}`);
      if (opciones.falla) throw new Error('no cargó');
    },
    screenshot: async (o: { path: string; fullPage: boolean }) => {
      eventos.push(`captura ${o.path.split('/').pop()} ${o.fullPage}`);
    },
  };
  const navegador = {
    newContext: async (o: { viewport: { width: number; height: number } }) => {
      viewports.push(o.viewport);
      return {
        newPage: async () => pagina,
        close: async () => {
          eventos.push('contexto cerrado');
        },
      };
    },
    close: async () => {
      eventos.push('navegador cerrado');
    },
  };
  return {
    eventos,
    viewports,
    playwright: { chromium: { launch: async () => navegador } },
  };
}

describe('capturar', () => {
  it('saca cada pantalla de página completa en laptop y en celular, con su nombre', async () => {
    const falso = playwrightFalso();
    const rutas = await evidencia.capturar({
      pantallas: [
        { nombre: 'Aviso de privacidad', ruta: '/legal/privacidad' },
        { nombre: 'terminos', ruta: '/legal/terminos' },
      ],
      url: 'http://localhost:3301',
      carpeta,
      playwright: falso.playwright,
    });
    expect(rutas.map((r: string) => r.split('/').pop())).toEqual([
      'aviso-de-privacidad-laptop-1366.png',
      'aviso-de-privacidad-celular-390.png',
      'terminos-laptop-1366.png',
      'terminos-celular-390.png',
    ]);
    expect(falso.viewports.map((v) => v.width)).toEqual([1366, 390, 1366, 390]);
    expect(falso.eventos).toContain(
      'goto http://localhost:3301/legal/privacidad',
    );
    expect(
      falso.eventos
        .filter((e) => e.startsWith('captura'))
        .every((e) => e.endsWith('true')),
    ).toBe(true);
  });

  it('cierra el navegador aunque una pantalla falle', async () => {
    const falso = playwrightFalso({ falla: true });
    await expect(
      evidencia.capturar({
        pantallas: [{ nombre: 'x', ruta: '/x' }],
        url: 'http://localhost:3301',
        carpeta,
        playwright: falso.playwright,
      }),
    ).rejects.toThrow('no cargó');
    expect(falso.eventos.at(-1)).toBe('navegador cerrado');
  });

  it('ejecuta el paso previo de la pantalla antes de capturar', async () => {
    const falso = playwrightFalso();
    const pasos: string[] = [];
    await evidencia.capturar({
      pantallas: [
        {
          nombre: 'x',
          ruta: '/x',
          preparar: async () => {
            pasos.push('preparar');
          },
        },
      ],
      url: 'http://localhost:3301',
      carpeta,
      playwright: falso.playwright,
    });
    expect(pasos).toEqual(['preparar', 'preparar']);
  });

  it('encuentra Playwright en una carpeta de módulos indicada', async () => {
    const modulos = join(carpeta, 'modulos');
    mkdirSync(join(modulos, 'playwright'), { recursive: true });
    writeFileSync(
      join(modulos, 'playwright', 'index.js'),
      'module.exports = { chromium: { marca: "falso" } };',
    );
    const playwright = await evidencia.cargarPlaywright({
      carpetas: [join(carpeta, 'no-existe'), modulos],
    });
    expect(playwright.chromium.marca).toBe('falso');
  });

  it('dice dónde buscó si no encuentra Playwright', async () => {
    await expect(
      evidencia.cargarPlaywright({ carpetas: [join(carpeta, 'vacia')] }),
    ).rejects.toThrow(/Playwright/);
  });
});

function pasosFalsos(opciones: { fallaEn?: string } = {}) {
  const eventos: string[] = [];
  const paso = (nombre: string) => async (a?: { raiz?: string }) => {
    eventos.push(`${nombre} ${a?.raiz ?? ''}`.trim());
    if (opciones.fallaEn === nombre) throw new Error(`falló ${nombre}`);
  };
  return {
    eventos,
    pasos: {
      crearWorktree: async (ref: string) => {
        eventos.push(`worktree ${ref}`);
        return '/tmp/wt-base';
      },
      quitarWorktree: async (ruta: string) => {
        eventos.push(`quitar ${ruta}`);
      },
      levantar: async (a: { raiz: string }) => {
        eventos.push(`levantar ${a.raiz}`);
        return { url: `url-de-${a.raiz}`, web: null };
      },
      apagar: paso('apagar'),
      recorrer: async (a: { carpeta: string; url: string }) => {
        eventos.push(`recorrer ${a.carpeta.split('/').pop()} ${a.url}`);
        if (opciones.fallaEn === 'recorrer') throw new Error('falló recorrer');
      },
    },
  };
}

describe('antesYDespues', () => {
  it('levanta, recorre y apaga el commit base antes de tocar la rama, nunca dos a la vez', async () => {
    const f = pasosFalsos();
    await evidencia.antesYDespues({
      raiz: '/repo',
      ref: 'origin/main',
      carpeta: '/ev',
      ...f.pasos,
    });
    expect(f.eventos).toEqual([
      'worktree origin/main',
      'levantar /tmp/wt-base',
      'recorrer antes url-de-/tmp/wt-base',
      'apagar /tmp/wt-base',
      'quitar /tmp/wt-base',
      'levantar /repo',
      'recorrer despues url-de-/repo',
      'apagar /repo',
    ]);
  });

  it('sin referencia base solo hace el después', async () => {
    const f = pasosFalsos();
    await evidencia.antesYDespues({
      raiz: '/repo',
      carpeta: '/ev',
      ...f.pasos,
    });
    expect(f.eventos).toEqual([
      'levantar /repo',
      'recorrer ev url-de-/repo',
      'apagar /repo',
    ]);
  });

  it('si el recorrido del antes falla, apaga, quita el worktree y no levanta la rama', async () => {
    const f = pasosFalsos({ fallaEn: 'recorrer' });
    await expect(
      evidencia.antesYDespues({
        raiz: '/repo',
        ref: 'origin/main',
        carpeta: '/ev',
        ...f.pasos,
      }),
    ).rejects.toThrow('falló recorrer');
    expect(f.eventos).toEqual([
      'worktree origin/main',
      'levantar /tmp/wt-base',
      'recorrer antes url-de-/tmp/wt-base',
      'apagar /tmp/wt-base',
      'quitar /tmp/wt-base',
    ]);
  });

  it('si el recorrido del después falla, igual apaga', async () => {
    const f = pasosFalsos({ fallaEn: 'recorrer' });
    await expect(
      evidencia.antesYDespues({ raiz: '/repo', carpeta: '/ev', ...f.pasos }),
    ).rejects.toThrow('falló recorrer');
    expect(f.eventos.at(-1)).toBe('apagar /repo');
  });
});

describe('correrRecorrido', () => {
  it('pasa al recorrido la API, las capturas y la consulta, y lo deja sin pasos si no exporta una función', async () => {
    const api = await servidorFalso();
    try {
      const recorrido = join(carpeta, 'recorrido.mjs');
      writeFileSync(
        recorrido,
        `export default async (ctx) => {
          await ctx.llamar('GET', '/nada');
          globalThis.__ctx = Object.keys(ctx).sort();
        };`,
      );
      await evidencia.correrRecorrido({
        recorrido,
        url: api.url,
        carpeta: join(carpeta, 'despues'),
        raiz,
      });
      expect((globalThis as unknown as { __ctx: string[] }).__ctx).toEqual([
        'api',
        'capturar',
        'carpeta',
        'consultar',
        'entrar',
        'llamar',
        'url',
        'web',
      ]);
      expect(readdirSync(join(carpeta, 'despues'))).toEqual([
        '01-GET-nada.txt',
      ]);

      const vacio = join(carpeta, 'vacio.mjs');
      writeFileSync(vacio, 'export const x = 1;');
      await expect(
        evidencia.correrRecorrido({
          recorrido: vacio,
          url: api.url,
          carpeta,
          raiz,
        }),
      ).rejects.toThrow(/export default/);
    } finally {
      await api.cerrar();
    }
  });
});

describe('leerArgumentos', () => {
  it('lee el recorrido, la base y la carpeta', () => {
    expect(
      evidencia.leerArgumentos(['r.mjs', '--base', 'origin/main', '--web']),
    ).toEqual({
      orden: 'recorrer',
      recorrido: 'r.mjs',
      ref: 'origin/main',
      carpeta: undefined,
      web: true,
      sinBase: false,
    });
    expect(evidencia.leerArgumentos(['consulta', 'select 1', 'uno'])).toEqual({
      orden: 'consulta',
      sql: 'select 1',
      nombre: 'uno',
    });
  });

  it('exige el recorrido y el valor de --base', () => {
    expect(() => evidencia.leerArgumentos([])).toThrow(/Uso/);
    expect(() => evidencia.leerArgumentos(['r.mjs', '--base'])).toThrow(/Uso/);
  });
});

describe('worktree temporal', () => {
  it('abre el commit base con las dependencias compartidas y sus propios workspaces, y se quita limpio', async () => {
    const ruta: string = await evidencia.crearWorktreeTemporal('HEAD', raiz);
    try {
      expect(existsSync(join(ruta, 'scripts/evidencia.mjs'))).toBe(true);
      expect(realpathSync(join(ruta, 'node_modules/typescript'))).toBe(
        realpathSync(join(raiz, 'node_modules/typescript')),
      );
      expect(realpathSync(join(ruta, 'node_modules/@destrabe/shared'))).toBe(
        realpathSync(join(ruta, 'shared')),
      );
    } finally {
      await evidencia.quitarWorktreeTemporal(ruta, raiz);
    }
    expect(existsSync(ruta)).toBe(false);
    expect(existsSync(join(raiz, 'node_modules/typescript'))).toBe(true);
    expect(existsSync(join(raiz, 'shared/package.json'))).toBe(true);
    const lista = execFileSync('git', ['worktree', 'list'], {
      cwd: raiz,
      encoding: 'utf8',
    });
    expect(lista).not.toContain(ruta);
  });
});
