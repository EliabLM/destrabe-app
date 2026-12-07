import { z } from 'zod';
import {
  httpsUrlSchema,
  latitudeSchema,
  LICENSE_PLATE_MAX_LENGTH,
  longitudeSchema,
  TRUCK_TYPE_MAX_LENGTH,
} from './inputBounds.schema';
import { ServiceStatus } from '../types/service';
import { paymentStatusSchema } from './payment.schema';
import {
  listServicesQuerySchema,
  serviceStatusSchema,
  serviceTypeSchema,
} from './service.schema';

/**
 * Schema for `POST /api/operator/profile` (cambio-008 / D1 / REQ-OP-001).
 *
 * Fields:
 * - `truckType` (string, required): tipo de vehículo (ej. "grúa", "plataforma")
 * - `licensePlate` (string, required): placa del vehículo (normalizada; formato colombiano AAA123 o AAA12B)
 * - `photoUrl` (string, optional): URL https de foto del operador/vehículo
 * - `available` (boolean, optional, default false): disponible para tomar servicios
 * - `lastLatitude` (number, optional): última latitud conocida
 * - `lastLongitude` (number, optional): última longitud conocida
 */
/**
 * Placa colombiana (#25): se recorta, se pasa a mayúsculas y se quitan espacios
 * y guiones. Acepta `AAA123` (carro) y `AAA12B` (moto).
 */
export const licensePlateSchema = z
  .string()
  .max(LICENSE_PLATE_MAX_LENGTH)
  .transform((v) => v.replace(/[\s-]/g, '').toUpperCase())
  .pipe(
    z
      .string()
      .regex(/^[A-Z]{3}\d{2}[A-Z\d]$/, 'licensePlate has invalid format'),
  );

export const createOperatorProfileSchema = z.object({
  truckType: z
    .string()
    .min(1, 'truckType is required')
    .max(TRUCK_TYPE_MAX_LENGTH),
  licensePlate: licensePlateSchema,
  photoUrl: httpsUrlSchema.optional(),
  available: z.boolean().optional().default(false),
  lastLatitude: latitudeSchema.optional(),
  lastLongitude: longitudeSchema.optional(),
});

/**
 * Schema for `PATCH /api/operator/location` (cambio-008 / D2 / REQ-OP-002).
 *
 * Fields:
 * - `lastLatitude` (number, required): nueva latitud
 * - `lastLongitude` (number, required): nueva longitud
 * - `available` (boolean, optional): toggle de disponibilidad
 */
export const updateLocationSchema = z.object({
  lastLatitude: latitudeSchema,
  lastLongitude: longitudeSchema,
  available: z.boolean().optional(),
});

/**
 * Schema for `GET /api/operator/services` query (#17 / REQ-OS-002).
 * Mismas reglas de `limit` y `cursor` que `GET /services`, más `status`
 * opcional (ACTIVE o COMPLETED). Estricto: la identidad sale de la sesión.
 */
export const listOperatorServicesQuerySchema = listServicesQuerySchema
  .extend({
    status: z.enum([ServiceStatus.ACTIVE, ServiceStatus.COMPLETED]).optional(),
  })
  .strict();

/** Elemento de la lista del operador (#17 / REQ-OS-004). */
export const operatorServiceItemSchema = z
  .object({
    id: z.string(),
    type: serviceTypeSchema,
    status: serviceStatusSchema,
    originLat: z.number(),
    originLng: z.number(),
    originAddress: z.string().nullable(),
    destLat: z.number().nullable(),
    destLng: z.number().nullable(),
    destAddress: z.string().nullable(),
    description: z.string().nullable(),
    createdAt: z.string().datetime(),
    client: z
      .object({
        name: z.string().nullable(),
        phoneNumber: z.string().nullable(),
      })
      .strict(),
    payment: z
      .object({ status: paymentStatusSchema, amount: z.number().int() })
      .strict()
      .nullable(),
  })
  .strict();

export const listOperatorServicesResponseSchema = z
  .object({
    items: z.array(operatorServiceItemSchema),
    nextCursor: z.string().nullable(),
  })
  .strict();

// ─── Inferred types ──────────────────────────────────────────────────────────

export type CreateOperatorProfileInput = z.infer<
  typeof createOperatorProfileSchema
>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type ListOperatorServicesQuery = z.infer<
  typeof listOperatorServicesQuerySchema
>;
export type OperatorServiceItem = z.infer<typeof operatorServiceItemSchema>;
export type ListOperatorServicesResponse = z.infer<
  typeof listOperatorServicesResponseSchema
>;
