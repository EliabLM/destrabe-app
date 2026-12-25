import { Prisma } from '@prisma/client';
import { COORD_FACTOR } from './serviceAccess';

export const ROUNDING_MARGIN_METERS = 100;

function roundedColumn(column: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`floor(${column} * ${COORD_FACTOR}::float8 + 0.5) / ${COORD_FACTOR}::float8`;
}

export function shownOriginWithin(
  center: { lat: number; lng: number },
  radiusMeters: number,
): Prisma.Sql {
  const point = Prisma.sql`ST_MakePoint(${center.lng}::float8, ${center.lat}::float8)::geography`;
  const shownLng = roundedColumn(Prisma.sql`s."originLng"`);
  const shownLat = roundedColumn(Prisma.sql`s."originLat"`);
  return Prisma.sql`(
    ST_DWithin(
      ST_MakePoint(s."originLng", s."originLat")::geography,
      ${point},
      ${radiusMeters + ROUNDING_MARGIN_METERS}::float8
    )
    AND ST_DWithin(
      ST_MakePoint(${shownLng}, ${shownLat})::geography,
      ${point},
      ${radiusMeters}::float8
    )
  )`;
}
