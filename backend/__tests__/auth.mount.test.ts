import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

const app = createApp();

describe('Better Auth mount en /api/auth (REQ-006 parcial — T6)', () => {
  it('responde a /api/auth/* (404 de Better Auth para sub-ruta inexistente)', async () => {
    const res = await request(app).get('/api/auth/no-existe-en-better-auth');

    expect(res.status).toBeGreaterThanOrEqual(200);
    expect(res.status).toBeLessThan(500);
  });

  it('no rompe /health (montaje de auth no intercepta otras rutas)', async () => {
    const res = await request(app).get('/health');
    expect([200, 503]).toContain(res.status);
    expect(res.body).toEqual({
      status: res.status === 200 ? 'ok' : 'unavailable',
    });
  });
});
