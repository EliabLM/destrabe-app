import type { Request, Response, NextFunction } from 'express';
import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { TERMS_VERSION } from '@destrabe/shared';

vi.mock('../src/lib/auth', () => ({
  auth: { api: { getSession: vi.fn(async () => null) } },
  authHandler: vi.fn((_req: Request, _res: Response, next: NextFunction) =>
    next(),
  ),
}));
vi.mock('../src/lib/prisma', () => ({ prisma: {} }));

import { createApp } from '../src/app';
import { renderLegalHtml } from '../src/lib/legal';

const app = createApp();

describe('GET /legal/* (REQ-LEG-003)', () => {
  it.each([
    ['privacidad', 'Aviso de privacidad'],
    ['terminos', 'Términos de uso'],
  ])('/legal/%s responde 200 con HTML sin sesión', async (slug, title) => {
    const res = await request(app).get(`/legal/${slug}`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain(`<h1>`);
    expect(res.text).toContain(title);
    expect(res.text).toContain(TERMS_VERSION);
    expect(res.text).toContain('Plantilla genérica');
  });

  it('un documento desconocido da 404', async () => {
    const res = await request(app).get('/legal/otro');
    expect(res.status).toBe(404);
  });
});

describe('renderLegalHtml', () => {
  it('convierte títulos, listas y negritas, y escapa el HTML', () => {
    const html = renderLegalHtml(
      'T',
      '# Uno\n\n## Dos\n\n- a <b>\n- b\n\nTexto **fuerte** y [enlace](/legal/privacidad)',
    );
    expect(html).toContain('<h1>Uno</h1>');
    expect(html).toContain('<h2>Dos</h2>');
    expect(html).toContain('<li>a &lt;b&gt;</li>');
    expect(html).toContain('<strong>fuerte</strong>');
    expect(html).toContain('<a href="/legal/privacidad">enlace</a>');
    expect(html).not.toContain('<b>');
    expect(html).toContain('<title>T</title>');
  });
});

describe('estilo de las páginas legales (#139)', () => {
  const html = renderLegalHtml('T', '# Uno');

  it('usa los colores y la tipografía de la app', () => {
    // Tokens de app/global.css: fondo, texto, enlace y aviso.
    for (const color of ['#F4F6F8', '#111827', '#0B4DB3', '#FFF1D1']) {
      expect(html).toContain(color);
    }
    expect(html).toMatch(/font-family:\s*Inter,/);
    expect(html).toMatch(/font-family:\s*Archivo,/);
  });

  it('no carga nada de terceros', () => {
    expect(html).not.toMatch(/https?:\/\/|@import|<script|<link/);
  });
});
