import { afterEach, describe, expect, it, vi } from 'vitest';

// #25 — sin EXPO_PUBLIC_API_URL la app apunta al puerto del backend (3000).

vi.mock('../src/stores/authStore', () => ({
  authStore: { getState: () => ({ token: null }) },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('baseURL del cliente HTTP', () => {
  it('usa localhost:3000 por defecto', async () => {
    vi.stubEnv('EXPO_PUBLIC_API_URL', undefined as unknown as string);
    delete process.env.EXPO_PUBLIC_API_URL;
    const { api } = await import('../src/lib/api');
    expect(api.defaults.baseURL).toBe('http://localhost:3000');
  });

  it('respeta EXPO_PUBLIC_API_URL', async () => {
    vi.stubEnv('EXPO_PUBLIC_API_URL', 'https://api.example.com');
    const { api } = await import('../src/lib/api');
    expect(api.defaults.baseURL).toBe('https://api.example.com');
  });
});
