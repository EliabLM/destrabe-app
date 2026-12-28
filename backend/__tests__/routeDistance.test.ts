import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock('../src/lib/logger', () => ({
  logger: { child: () => ({ warn, info: vi.fn(), error: vi.fn() }) },
}));

import { env, parseEnv } from '../src/lib/env';
import { ROUTE_TIMEOUT_MS, measureRoute } from '../src/services/routeDistance';

const TOKEN = 'pk.eyJ1IjoicHJ1ZWJhIn0.firma-de-prueba';
const ORIGIN = { lat: 4.65, lng: -74.1 };
const DEST = { lat: 4.7, lng: -74.05 };
const STRAIGHT_METERS = 7_850;

const fetchMock = vi.fn();
const original = env.MAPBOX_ACCESS_TOKEN;

const route = (distance: unknown) =>
  new Response(JSON.stringify({ code: 'Ok', routes: [{ distance }] }), {
    status: 200,
  });

beforeEach(() => {
  fetchMock.mockReset();
  warn.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  env.MAPBOX_ACCESS_TOKEN = TOKEN;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  env.MAPBOX_ACCESS_TOKEN = original;
});

const logged = () => JSON.stringify(warn.mock.calls);

describe('MAPBOX_ACCESS_TOKEN (#292)', () => {
  it('es opcional y vacío cuenta como ausente', () => {
    expect(parseEnv({ NODE_ENV: 'test' }).MAPBOX_ACCESS_TOKEN).toBeUndefined();
    expect(
      parseEnv({ NODE_ENV: 'test', MAPBOX_ACCESS_TOKEN: '  ' })
        .MAPBOX_ACCESS_TOKEN,
    ).toBeUndefined();
  });

  it('acepta un token de Mapbox', () => {
    expect(
      parseEnv({ NODE_ENV: 'test', MAPBOX_ACCESS_TOKEN: TOKEN })
        .MAPBOX_ACCESS_TOKEN,
    ).toBe(TOKEN);
  });

  it('rechaza lo que no es un token de Mapbox sin repetirlo', () => {
    const run = () =>
      parseEnv({ NODE_ENV: 'test', MAPBOX_ACCESS_TOKEN: 'otro-valor-secreto' });
    expect(run).toThrow(/MAPBOX_ACCESS_TOKEN/);
    try {
      run();
    } catch (err) {
      expect(String(err)).not.toContain('otro-valor-secreto');
    }
  });
});

describe('measureRoute (#292)', () => {
  it('pide la ruta en carro a Mapbox y devuelve sus metros', async () => {
    fetchMock.mockResolvedValue(route(9_876.4));

    await expect(measureRoute(ORIGIN, DEST)).resolves.toEqual({
      meters: 9_876,
      kind: 'ROAD',
    });

    const url = new URL(fetchMock.mock.calls[0]![0] as string);
    expect(url.origin + url.pathname).toBe(
      'https://api.mapbox.com/directions/v5/mapbox/driving/-74.1,4.65;-74.05,4.7',
    );
    expect(url.searchParams.get('access_token')).toBe(TOKEN);
    expect(fetchMock.mock.calls[0]![1].signal).toBeInstanceOf(AbortSignal);
  });

  it('sin token no llama a Mapbox y da la línea recta', async () => {
    env.MAPBOX_ACCESS_TOKEN = undefined;

    await expect(measureRoute(ORIGIN, DEST)).resolves.toEqual({
      meters: STRAIGHT_METERS,
      kind: 'STRAIGHT_LINE',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['un error HTTP', () => new Response('fallo', { status: 500 })],
    [
      'sin ruta',
      () => new Response(JSON.stringify({ code: 'NoRoute', routes: [] })),
    ],
    ['una distancia inválida', () => route('lejos')],
    ['un cuerpo que no es JSON', () => new Response('<html>')],
  ])('con %s da la línea recta', async (_caso, reply) => {
    fetchMock.mockResolvedValue(reply());

    await expect(measureRoute(ORIGIN, DEST)).resolves.toEqual({
      meters: STRAIGHT_METERS,
      kind: 'STRAIGHT_LINE',
    });
    expect(warn).toHaveBeenCalledOnce();
  });

  it('si la red falla da la línea recta y no registra el token', async () => {
    fetchMock.mockRejectedValue(
      new TypeError(`fetch failed for ?access_token=${TOKEN}`),
    );

    await expect(measureRoute(ORIGIN, DEST)).resolves.toMatchObject({
      kind: 'STRAIGHT_LINE',
    });
    expect(warn).toHaveBeenCalledOnce();
    expect(logged()).not.toContain(TOKEN);
    expect(logged()).not.toContain('access_token');
  });

  it(`si tarda más de ${ROUTE_TIMEOUT_MS} ms corta y da la línea recta`, async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
        }),
    );

    const result = measureRoute(ORIGIN, DEST);
    await vi.advanceTimersByTimeAsync(ROUTE_TIMEOUT_MS);

    await expect(result).resolves.toEqual({
      meters: STRAIGHT_METERS,
      kind: 'STRAIGHT_LINE',
    });
    expect(ROUTE_TIMEOUT_MS).toBeLessThanOrEqual(3_000);
    expect(warn.mock.calls[0]![0]).toMatchObject({ reason: 'timeout' });
  });
});
