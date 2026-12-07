import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

const app = createApp();

describe('notFound middleware', () => {
  it('responds 404 with { error, code: "NOT_FOUND" } for unknown routes', async () => {
    const res = await request(app).get('/no-existe');
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('error');
    expect(res.body.code).toBe('NOT_FOUND');
  });
});

describe('notFound bajo /api (#25)', () => {
  it('responde 404 a una ruta /api desconocida, sin sesión', async () => {
    const res = await request(app).get('/api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('las invitaciones siguen exigiendo sesión (401)', async () => {
    const res = await request(app)
      .post('/api/admin/operator-invitations')
      .send({});
    expect(res.status).toBe(401);
  });
});
