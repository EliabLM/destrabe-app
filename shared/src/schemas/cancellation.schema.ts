import { z } from 'zod';

export const refundOutcomeSchema = z.enum(['FULL', 'NONE']);

export const cancelServiceSchema = z
  .object({ expectedRefund: refundOutcomeSchema })
  .strict();

export const cancellationPreviewSchema = z
  .object({
    refund: refundOutcomeSchema,
    refundAmount: z.number().int(),
    refundableUntil: z.string().datetime().nullable(),
  })
  .strict();

export type RefundOutcome = z.infer<typeof refundOutcomeSchema>;
export type CancelServiceInput = z.infer<typeof cancelServiceSchema>;
export type CancellationPreview = z.infer<typeof cancellationPreviewSchema>;
