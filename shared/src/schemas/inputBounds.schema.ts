import { z } from 'zod';

export const LATITUDE_MIN = -90;
export const LATITUDE_MAX = 90;
export const LONGITUDE_MIN = -180;
export const LONGITUDE_MAX = 180;

export const COLOMBIA_LATITUDE_MIN = -4.3;
export const COLOMBIA_LATITUDE_MAX = 13.6;
export const COLOMBIA_LONGITUDE_MIN = -82.0;
export const COLOMBIA_LONGITUDE_MAX = -66.8;

export const COLOMBIA_ONLY_MESSAGE =
  'Por ahora Destrabe solo funciona en Colombia';

export const NEARBY_MIN_RADIUS_KM = 1;
export const NEARBY_MAX_RADIUS_KM = 25;
export const NEARBY_MAX_RESULTS = 50;

export const QUOTE_AMOUNT_MIN_COP = 50_000;
export const QUOTE_AMOUNT_MAX_COP = 2_000_000;

export const QUOTE_ARRIVAL_MIN_MINUTES = 5;
export const QUOTE_ARRIVAL_MAX_MINUTES = 120;

export const SERVICE_DESCRIPTION_MAX_LENGTH = 500;
export const VEHICLE_DESCRIPTION_MAX_LENGTH = 60;
export const SERVICE_REFERENCE_MAX_LENGTH = 80;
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

const HTTPS_URL_REGEX = /^https:\/\/[^\s/$.?#][^\s]*$/i;

function isHttpsUrl(value: string): boolean {
  return HTTPS_URL_REGEX.test(value);
}

export const httpsUrlSchema = z
  .string()
  .max(PHOTO_URL_MAX_LENGTH)
  .refine(isHttpsUrl, { message: 'URL must use https' });

export const copAmountSchema = z
  .number()
  .int('amount must be an integer number of COP')
  .min(QUOTE_AMOUNT_MIN_COP)
  .max(QUOTE_AMOUNT_MAX_COP);

export const arrivalMinutesSchema = z
  .number()
  .int()
  .min(QUOTE_ARRIVAL_MIN_MINUTES)
  .max(QUOTE_ARRIVAL_MAX_MINUTES);

export const acceptedAmountSchema = z
  .number()
  .int('amount must be an integer number of COP')
  .positive()
  .max(QUOTE_AMOUNT_MAX_COP);
