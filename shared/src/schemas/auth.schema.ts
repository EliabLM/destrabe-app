import { z } from 'zod';
import { userRoleSchema } from './user.schema';

export const COLOMBIAN_MOBILE_REGEX = /^\+573\d{9}$/;

export function isColombianMobile(phoneNumber: unknown): boolean {
  return (
    typeof phoneNumber === 'string' && COLOMBIAN_MOBILE_REGEX.test(phoneNumber)
  );
}

const phoneNumberField = z
  .string()
  .min(1, 'phoneNumber es requerido')
  .regex(
    COLOMBIAN_MOBILE_REGEX,
    'phoneNumber debe ser un móvil colombiano (ej. +573001234567)',
  );

const otpCodeField = z
  .string()
  .min(6, 'code debe tener 6 dígitos')
  .max(6, 'code debe tener 6 dígitos')
  .regex(/^\d{6}$/, 'code debe ser numérico');

export const sendOtpRequestSchema = z.object({
  phoneNumber: phoneNumberField,
});

export const verifyOtpRequestSchema = z.object({
  phoneNumber: phoneNumberField,
  code: otpCodeField,
});

export const authUserSchema = z.object({
  id: z.string(),
  phone: z.string(),
  role: userRoleSchema,
});

export const authSessionMetaSchema = z.object({
  id: z.string(),
  token: z.string(),
  userId: z.string(),
  expiresAt: z.union([z.string(), z.date()]),
});

export const authSessionSchema = z.object({
  user: authUserSchema,
  session: authSessionMetaSchema,
});

export type SendOtpRequestDTO = z.infer<typeof sendOtpRequestSchema>;
export type VerifyOtpRequestDTO = z.infer<typeof verifyOtpRequestSchema>;
export type AuthUserDTO = z.infer<typeof authUserSchema>;
export type AuthSessionDTO = z.infer<typeof authSessionSchema>;
