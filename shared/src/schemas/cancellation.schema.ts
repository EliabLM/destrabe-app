import { z } from 'zod';
import { ServiceType } from '../types/service';

export const refundOutcomeSchema = z.enum(['FULL', 'NONE']);

export const cancelServiceSchema = z
  .object({ expectedRefund: refundOutcomeSchema })
  .strict();

export const noShowPreviewSchema = z
  .object({ reportableFrom: z.string().datetime() })
  .strict();

export const cancellationPreviewSchema = z
  .object({
    refund: refundOutcomeSchema,
    refundAmount: z.number().int(),
    refundableUntil: z.string().datetime().nullable(),
  })
  .strict();

export const refundCaseReasonSchema = z.enum([
  'OPERATOR_CANCELLED',
  'CLIENT_CANCELLED',
  'DUPLICATE',
  'AMOUNT_MISMATCH',
  'SERVICE_CHANGED',
  'LATE',
  'OPERATOR_NO_SHOW',
]);

export const REFUND_NOTE_MAX_LENGTH = 500;

export const closeRefundCaseSchema = z
  .object({ note: z.string().trim().max(REFUND_NOTE_MAX_LENGTH).optional() })
  .strict()
  .prefault({});

export const refundCaseStatusSchema = z.enum(['PENDING', 'DONE']);

export const refundCaseItemSchema = z
  .object({
    id: z.string(),
    serviceId: z.string(),
    amount: z.number().int(),
    currency: z.string(),
    reason: refundCaseReasonSchema,
    status: refundCaseStatusSchema,
    createdAt: z.string().datetime(),
    closedAt: z.string().datetime().nullable(),
  })
  .strict();

export const serviceRefundCaseSchema = refundCaseItemSchema
  .extend({ dueDate: z.iso.date() })
  .strict();

export const clientRefundCaseItemSchema = serviceRefundCaseSchema
  .extend({
    serviceType: z.nativeEnum(ServiceType),
    serviceCreatedAt: z.string().datetime(),
  })
  .strict();

export const listRefundCasesResponseSchema = z
  .object({
    items: z.array(clientRefundCaseItemSchema),
    nextCursor: z.string().nullable(),
  })
  .strict();

export const adminRefundCaseItemSchema = refundCaseItemSchema
  .extend({
    dueDate: z.iso.date(),
    clientPhone: z.string().nullable(),
    reference: z.string().nullable(),
    transactionId: z.string().nullable(),
    clientReports: z.number().int(),
    operatorReports: z.number().int().nullable(),
    closedBy: z
      .object({ id: z.string(), name: z.string().nullable() })
      .strict()
      .nullable(),
    note: z.string().nullable(),
  })
  .strict();

export const listAdminRefundCasesResponseSchema = z
  .object({
    items: z.array(adminRefundCaseItemSchema),
    nextCursor: z.string().nullable(),
  })
  .strict();

export type CloseRefundCaseInput = z.infer<typeof closeRefundCaseSchema>;
export type RefundCaseStatus = z.infer<typeof refundCaseStatusSchema>;
export type AdminRefundCaseItem = z.infer<typeof adminRefundCaseItemSchema>;
export type ListAdminRefundCasesResponse = z.infer<
  typeof listAdminRefundCasesResponseSchema
>;
export type RefundCaseItem = z.infer<typeof refundCaseItemSchema>;
export type RefundCaseReason = z.infer<typeof refundCaseReasonSchema>;
export type ServiceRefundCase = z.infer<typeof serviceRefundCaseSchema>;
export type ClientRefundCaseItem = z.infer<typeof clientRefundCaseItemSchema>;
export type NoShowPreview = z.infer<typeof noShowPreviewSchema>;
export type ListRefundCasesResponse = z.infer<
  typeof listRefundCasesResponseSchema
>;
export type RefundOutcome = z.infer<typeof refundOutcomeSchema>;
export type CancelServiceInput = z.infer<typeof cancelServiceSchema>;
export type CancellationPreview = z.infer<typeof cancellationPreviewSchema>;
