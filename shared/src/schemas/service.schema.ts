import { z } from 'zod';
import { ServiceStatus, ServiceType, VehicleType } from '../types/service';
import { refundCaseStatusSchema } from './cancellation.schema';
import {
  acceptedAmountSchema,
  arrivalMinutesSchema,
  copAmountSchema,
  latitudeQuerySchema,
  latitudeSchema,
  longitudeQuerySchema,
  longitudeSchema,
  nearbyRadiusKmQuerySchema,
  SERVICE_DESCRIPTION_MAX_LENGTH,
  VEHICLE_DESCRIPTION_MAX_LENGTH,
  SERVICE_REFERENCE_MAX_LENGTH,
} from './inputBounds.schema';

export const serviceStatusSchema = z.nativeEnum(ServiceStatus);
export const serviceTypeSchema = z.nativeEnum(ServiceType);
export const vehicleTypeSchema = z.nativeEnum(VehicleType);

export const vehicleTypesSchema = z
  .array(vehicleTypeSchema)
  .min(1, 'vehicleTypes needs at least one type')
  .refine((types) => new Set(types).size === types.length, {
    message: 'vehicleTypes has repeated types',
  });
export const vehicleDescriptionSchema = z
  .string()
  .trim()
  .min(1)
  .max(VEHICLE_DESCRIPTION_MAX_LENGTH);

const referenceSchema = z
  .string()
  .trim()
  .max(SERVICE_REFERENCE_MAX_LENGTH)
  .optional()
  .transform((value) => value || undefined);

export const createServiceSchema = z.object({
  type: serviceTypeSchema,
  originLat: latitudeSchema,
  originLng: longitudeSchema,
  destLat: latitudeSchema,
  destLng: longitudeSchema,
  originReference: referenceSchema,
  destReference: referenceSchema,
  description: z.string().max(SERVICE_DESCRIPTION_MAX_LENGTH).optional(),
  vehicleType: vehicleTypeSchema,
  vehicleDescription: vehicleDescriptionSchema,
});

export const nearbyServicesQuerySchema = z.object({
  lat: latitudeQuerySchema,
  lng: longitudeQuerySchema,
  radiusKm: nearbyRadiusKmQuerySchema.optional(),
});

export const updateServiceStatusSchema = z.object({
  status: serviceStatusSchema,
});

export const createQuoteSchema = z.object({
  amount: copAmountSchema,
  estimatedMinutes: arrivalMinutesSchema,
  note: z.string().max(500).optional(),
});

export const acceptQuoteSchema = z
  .object({ expectedAmount: acceptedAmountSchema })
  .strict();

export const quoteEstimateQuerySchema = z
  .object({
    amount: z.string().regex(/^\d+$/).transform(Number).pipe(copAmountSchema),
  })
  .strict();

export const quoteEstimateSchema = z.object({
  amount: z.number().int(),
  commission: z.number().int(),
  operatorAmount: z.number().int(),
});

export type QuoteEstimateQuery = z.infer<typeof quoteEstimateQuerySchema>;
export type QuoteEstimate = z.infer<typeof quoteEstimateSchema>;

const listPageQuerySchema = z
  .object({
    limit: z
      .string()
      .regex(/^[1-9][0-9]*$/)
      .transform(Number)
      .pipe(z.number().int().min(1).max(100))
      .prefault('20'),
    cursor: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,512}$/)
      .optional(),
  })
  .strict();

export const listServicesQuerySchema = listPageQuerySchema;
export const listRefundCasesQuerySchema = listPageQuerySchema;
export const listAdminRefundCasesQuerySchema = listPageQuerySchema
  .extend({ status: refundCaseStatusSchema.default('PENDING') })
  .strict();

export type ListAdminRefundCasesQuery = z.infer<
  typeof listAdminRefundCasesQuerySchema
>;

export const serviceListItemSchema = z
  .object({
    id: z.string(),
    type: serviceTypeSchema,
    status: serviceStatusSchema,
    originLat: z.number(),
    originLng: z.number(),
    destLat: z.number().nullable(),
    destLng: z.number().nullable(),
    description: z.string().nullable(),
    vehicleType: vehicleTypeSchema.nullable(),
    vehicleDescription: z.string().nullable(),
    expiresAt: z.string().datetime(),
    createdAt: z.string().datetime(),
    paymentDueAt: z.string().datetime().nullable(),
  })
  .strict();

export const listServicesResponseSchema = z
  .object({
    items: z.array(serviceListItemSchema),
    nextCursor: z.string().nullable(),
  })
  .strict();

export type ListServicesQuery = z.infer<typeof listServicesQuerySchema>;
export type ServiceListItem = z.infer<typeof serviceListItemSchema>;
export type ListServicesResponse = z.infer<typeof listServicesResponseSchema>;

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type NearbyServicesQuery = z.infer<typeof nearbyServicesQuerySchema>;
export type UpdateServiceStatusInput = z.infer<
  typeof updateServiceStatusSchema
>;
export type CreateQuoteInput = z.infer<typeof createQuoteSchema>;
export type AcceptQuoteInput = z.infer<typeof acceptQuoteSchema>;
