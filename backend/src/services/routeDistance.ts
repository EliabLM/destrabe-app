import { env } from '../lib/env';
import { logger } from '../lib/logger';

const log = logger.child({ module: 'routeDistance' });

export const ROUTE_TIMEOUT_MS = 2_500;
const DIRECTIONS_URL = 'https://api.mapbox.com/directions/v5/mapbox/driving';
const EARTH_RADIUS_METERS = 6_371_000;

export type DistanceKind = 'ROAD' | 'STRAIGHT_LINE';

export interface Point {
  lat: number;
  lng: number;
}

export interface RouteDistance {
  meters: number;
  kind: DistanceKind;
}

export function straightLineMeters(a: Point, b: Point): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) *
      Math.cos(rad(b.lat)) *
      Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h)));
}

class RouteUnavailable extends Error {
  constructor(
    readonly reason: string,
    readonly status?: number,
  ) {
    super(reason);
  }
}

async function roadMeters(
  origin: Point,
  dest: Point,
  token: string,
): Promise<number> {
  const url = new URL(
    `${DIRECTIONS_URL}/${origin.lng},${origin.lat};${dest.lng},${dest.lat}`,
  );
  url.searchParams.set('alternatives', 'false');
  url.searchParams.set('overview', 'false');
  url.searchParams.set('steps', 'false');
  url.searchParams.set('access_token', token);

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ROUTE_TIMEOUT_MS);

  try {
    let res: Response;
    try {
      res = await fetch(url.toString(), { signal: controller.signal });
    } catch {
      throw new RouteUnavailable(timedOut ? 'timeout' : 'network');
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new RouteUnavailable('http_status', res.status);
    }
    let body: { routes?: Array<{ distance?: unknown }> };
    try {
      body = (await res.json()) as typeof body;
    } catch {
      throw new RouteUnavailable(timedOut ? 'timeout' : 'bad_response');
    }
    const distance = body.routes?.[0]?.distance;
    if (typeof distance !== 'number' || !Number.isFinite(distance)) {
      throw new RouteUnavailable('no_route');
    }
    return Math.round(distance);
  } finally {
    clearTimeout(timer);
  }
}

export async function measureRoute(
  origin: Point,
  dest: Point,
): Promise<RouteDistance> {
  const token = env.MAPBOX_ACCESS_TOKEN;
  if (token) {
    try {
      return { meters: await roadMeters(origin, dest, token), kind: 'ROAD' };
    } catch (err) {
      const { reason, status } =
        err instanceof RouteUnavailable
          ? err
          : { reason: 'unexpected', status: undefined };
      log.warn(
        { reason, status },
        'Mapbox route unavailable; using straight-line distance',
      );
    }
  }
  return { meters: straightLineMeters(origin, dest), kind: 'STRAIGHT_LINE' };
}
