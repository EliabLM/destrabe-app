import { z } from 'zod';
import { COLOMBIAN_MOBILE_REGEX } from './auth.schema';

export const issueOperatorInvitationSchema = z
  .object({
    phoneNumber: z.string().regex(COLOMBIAN_MOBILE_REGEX),
  })
  .strict();

export const redeemOperatorInvitationSchema = z
  .object({
    token: z.string().regex(/^[0-9a-f]{64}$/),
  })
  .strict();
