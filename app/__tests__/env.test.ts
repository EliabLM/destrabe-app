import { describe, it, expect, afterEach, vi } from 'vitest';

async function loadWith(vars: Record<string, string>) {
  vi.resetModules();
  vi.stubEnv('EXPO_PUBLIC_API_URL', undefined);
  vi.stubEnv('EXPO_PUBLIC_MAPBOX_TOKEN', undefined);
  for (const [name, value] of Object.entries(vars)) vi.stubEnv(name, value);
  const { loadEnv } = await import('../src/lib/env');
  return loadEnv();
}

describe('entorno de la app', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('arranca sin token de Mapbox', async () => {
    const result = await loadWith({
      EXPO_PUBLIC_API_URL: 'https://api.test.invalid',
    });
    expect(result.ok).toBe(true);
  });

  it('arranca con el token de Mapbox vacío', async () => {
    const result = await loadWith({
      EXPO_PUBLIC_API_URL: 'https://api.test.invalid',
      EXPO_PUBLIC_MAPBOX_TOKEN: '',
    });
    expect(result.ok).toBe(true);
  });

  it('sigue exigiendo la URL de la API', async () => {
    const result = await loadWith({});
    expect(result).toEqual({
      ok: false,
      missing: 'Falta EXPO_PUBLIC_API_URL o no es una URL válida.',
    });
  });
});
