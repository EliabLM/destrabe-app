import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

describe('imagen Docker (DCC-29)', () => {
  const dockerfile = read('Dockerfile');

  it('declara un HEALTHCHECK con node contra /health/live', () => {
    expect(dockerfile).toMatch(/^HEALTHCHECK .*\bCMD node\b.*\/health\/live/ms);
  });

  it('no instala curl ni wget', () => {
    const sinComentarios = dockerfile
      .split('\n')
      .filter((l) => !l.trimStart().startsWith('#'))
      .join('\n');
    expect(sinComentarios).not.toMatch(/\b(curl|wget)\b/);
  });
});

describe('job docker del CI (DCC-29)', () => {
  const ci = read('.github/workflows/ci.yml');
  const job = ci.slice(ci.indexOf('\n  docker:'));

  it('tiene un servicio Postgres con PostGIS', () => {
    expect(job).toContain('imresamu/postgis:16-3.4');
  });

  it.each([
    ['/health/live', '/health/live'],
    ['/health/ready', '/health/ready'],
    ['PID 1 es node', '/proc/1/comm'],
    ['estado healthy', 'healthy'],
    ['apagado con docker stop', 'docker stop'],
    ['log de apagado', 'shutdown complete'],
  ])('comprueba %s', (_n, text) => {
    expect(job).toContain(text);
  });
});
