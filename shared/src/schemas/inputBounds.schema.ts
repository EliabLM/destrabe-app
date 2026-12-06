import { z } from 'zod';

/**
 * Límites de entrada compartidos (DCC-03).
 *
 * Coordenadas WGS84 finitas dentro de Colombia (DCC-21); textos y URL acotados; radio y número
 * de resultados de `GET /services/nearby` con tope.
 */

export const LATITUDE_MIN = -90;
export const LATITUDE_MAX = 90;
export const LONGITUDE_MIN = -180;
export const LONGITUDE_MAX = 180;

/**
 * Rectángulo aproximado de Colombia, con San Andrés y Providencia (DCC-21).
 * Toca zonas de países vecinos; es aceptado para el MVP.
 */
export const COLOMBIA_LATITUDE_MIN = -4.3;
export const COLOMBIA_LATITUDE_MAX = 13.6;
export const COLOMBIA_LONGITUDE_MIN = -82.0;
export const COLOMBIA_LONGITUDE_MAX = -66.8;

export const COLOMBIA_ONLY_MESSAGE =
  'Por ahora Destrabe solo funciona en Colombia';

/** Radio de búsqueda permitido en `GET /services/nearby` (km). */
export const NEARBY_MIN_RADIUS_KM = 1;
export const NEARBY_MAX_RADIUS_KM = 25;
/** Máximo de filas que devuelve `GET /services/nearby`. */
export const NEARBY_MAX_RESULTS = 50;

/**
 * Importe de una cotización en pesos colombianos enteros (DCC-08). Los
 * límites se cambian aquí: los usan el backend y la app.
 */
export const QUOTE_AMOUNT_MIN_COP = 10_000;
export const QUOTE_AMOUNT_MAX_COP = 2_000_000;

export const SERVICE_DESCRIPTION_MAX_LENGTH = 500;
export const PHOTO_URL_MAX_LENGTH = 2048;
export const TRUCK_TYPE_MAX_LENGTH = 60;
export const LICENSE_PLATE_MAX_LENGTH = 20;

export const latitudeSchema = z
  .number()
  .finite()
  .min(COLOMBIA_LATITUDE_MIN, COLOMBIA_ONLY_MESSAGE)
  .max(COLOMBIA_LATITUDE_MAX, COLOMBIA_ONLY_MESSAGE);

export const longitudeSchema = z
  .number()
  .finite()
  .min(COLOMBIA_LONGITUDE_MIN, COLOMBIA_ONLY_MESSAGE)
  .max(COLOMBIA_LONGITUDE_MAX, COLOMBIA_ONLY_MESSAGE);

/**
 * Número en query string (`?lat=4.65`). Rechaza el valor vacío, que
 * `z.coerce.number()` convertiría en 0. `transform(Number)` + `pipe` tipa
 * igual con zod 3 y zod 4.
 */
const queryNumber = (min: number, max: number, message?: string) =>
  z
    .string()
    .trim()
    .min(1)
    .transform(Number)
    .pipe(z.number().finite().min(min, message).max(max, message));

export const latitudeQuerySchema = queryNumber(
  COLOMBIA_LATITUDE_MIN,
  COLOMBIA_LATITUDE_MAX,
  COLOMBIA_ONLY_MESSAGE,
);
export const longitudeQuerySchema = queryNumber(
  COLOMBIA_LONGITUDE_MIN,
  COLOMBIA_LONGITUDE_MAX,
  COLOMBIA_ONLY_MESSAGE,
);
export const nearbyRadiusKmQuerySchema = queryNumber(
  NEARBY_MIN_RADIUS_KM,
  NEARBY_MAX_RADIUS_KM,
);

/**
 * `https://` (sin distinguir mayúsculas) seguido de un host no vacío y sin
 * espacios. Regex en vez de `new URL()`, que lanza en React Native 0.74.
 */
const HTTPS_URL_REGEX = /^https:\/\/[^\s/$.?#][^\s]*$/i;

function isHttpsUrl(value: string): boolean {
  return HTTPS_URL_REGEX.test(value);
}

/**
 * URL absoluta `https:` (sin distinguir mayúsculas en el esquema) de como
 * máximo `PHOTO_URL_MAX_LENGTH` caracteres.
 */
export const httpsUrlSchema = z
  .string()
  .max(PHOTO_URL_MAX_LENGTH)
  .refine(isHttpsUrl, { message: 'URL must use https' });

/** Importe en pesos COP: entero y dentro de los límites de cotización. */
export const copAmountSchema = z
  .number()
  .int('amount must be an integer number of COP')
  .min(QUOTE_AMOUNT_MIN_COP)
  .max(QUOTE_AMOUNT_MAX_COP);
