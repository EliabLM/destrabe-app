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
  vehicleTypeSchema,
  vehicleTypesSchema,
} from './service.schema';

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
  vehicleTypes: vehicleTypesSchema,
  photoUrl: httpsUrlSchema.optional(),
  available: z.boolean().optional().default(false),
  lastLatitude: latitudeSchema.optional(),
  lastLongitude: longitudeSchema.optional(),
});

export const updateOperatorProfileSchema = z
  .object({ vehicleTypes: vehicleTypesSchema })
  .strict();

export const updateLocationSchema = z
  .object({
    lastLatitude: latitudeSchema.optional(),
    lastLongitude: longitudeSchema.optional(),
    available: z.boolean().optional(),
  })
  .superRefine((body, ctx) => {
    const onlyTurningOff =
      body.available === false &&
      body.lastLatitude === undefined &&
      body.lastLongitude === undefined;
    if (onlyTurningOff) return;
    for (const field of ['lastLatitude', 'lastLongitude'] as const) {
      if (body[field] === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: `${field} is required`,
        });
      }
    }
  });

export const listOperatorServicesQuerySchema = listServicesQuerySchema
  .extend({
    status: z.enum([ServiceStatus.ACTIVE, ServiceStatus.COMPLETED]).optional(),
  })
  .strict();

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
    vehicleType: vehicleTypeSchema.nullable(),
    vehicleDescription: z.string().nullable(),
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

export type CreateOperatorProfileInput = z.infer<
  typeof createOperatorProfileSchema
>;
export type UpdateOperatorProfileInput = z.infer<
  typeof updateOperatorProfileSchema
>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type ListOperatorServicesQuery = z.infer<
  typeof listOperatorServicesQuerySchema
>;
export type OperatorServiceItem = z.infer<typeof operatorServiceItemSchema>;
export type ListOperatorServicesResponse = z.infer<
  typeof listOperatorServicesResponseSchema
>;
