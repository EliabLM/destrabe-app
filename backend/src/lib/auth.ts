import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { bearer, phoneNumber } from 'better-auth/plugins';
import { toNodeHandler } from 'better-auth/node';
import { isColombianMobile, TERMS_VERSION } from '@destrabe/shared';
import { prisma } from './prisma';
import { env } from './env';
import { sendOtp } from './plivo';
import {
  checkSmsAllowed,
  clientIpFromHeaders,
  isOtpTestNumber,
  reserveSmsSend,
} from './smsGuard';

export const OTP_EXPIRES_IN_SECONDS = 5 * 60;
export const OTP_ALLOWED_ATTEMPTS = 3;

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  advanced: {
    ipAddress: {
      ipAddressHeaders: ['x-forwarded-for'],
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === '/phone-number/send-otp') {
        await checkSmsAllowed(
          ctx.body?.phoneNumber,
          clientIpFromHeaders(ctx.headers ?? ctx.request?.headers),
        );
        return;
      }
      if (ctx.path === '/phone-number/verify') {
        if (ctx.body?.updatePhoneNumber) {
          throw new APIError('BAD_REQUEST', {
            message: 'El número de teléfono no se puede cambiar',
            code: 'PHONE_CHANGE_NOT_ALLOWED',
          });
        }
        const phone = ctx.body?.phoneNumber;
        if (typeof phone !== 'string') return;
        if (ctx.body?.acceptedTermsVersion === TERMS_VERSION) return;
        const existing = await ctx.context.adapter.findOne({
          model: 'user',
          where: [{ field: 'phoneNumber', value: phone }],
        });
        if (!existing) {
          throw new APIError('BAD_REQUEST', {
            message:
              'Debe aceptar los términos de uso y el aviso de privacidad',
            code: 'TERMS_NOT_ACCEPTED',
          });
        }
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/phone-number/verify') return;
      if (ctx.body?.acceptedTermsVersion !== TERMS_VERSION) return;
      const returned = ctx.context.returned as
        { user?: { id?: string } } | undefined;
      const userId = returned?.user?.id;
      if (!userId || returned instanceof Error) return;
      await ctx.context.internalAdapter.updateUser(userId, {
        termsVersion: TERMS_VERSION,
        termsAcceptedAt: new Date(),
      });
    }),
  },
  disabledPaths: ['/update-user'],
  databaseHooks: {
    session: {
      create: {
        after: async (session) => {
          await prisma.session.deleteMany({
            where: { id: session.id, user: { deletedAt: { not: null } } },
          });
        },
      },
    },
  },
  plugins: [
    bearer(),
    phoneNumber({
      phoneNumberValidator: (phone) => isColombianMobile(phone),
      sendOTP: async ({ phoneNumber, code }, ctx) => {
        if (isOtpTestNumber(phoneNumber) && ctx) {
          const identifier = `phone-number-otp-${phoneNumber}`;
          await ctx.context.internalAdapter.deleteVerificationByIdentifier(
            identifier,
          );
          await ctx.context.internalAdapter.createVerificationValue({
            identifier,
            value: `${env.OTP_TEST_CODE}:0`,
            expiresAt: new Date(Date.now() + OTP_EXPIRES_IN_SECONDS * 1000),
          });
          return;
        }
        await reserveSmsSend(
          phoneNumber,
          clientIpFromHeaders(ctx?.headers ?? ctx?.request?.headers),
        );
        await sendOtp(phoneNumber, code);
      },
      otpLength: 6,
      expiresIn: OTP_EXPIRES_IN_SECONDS,
      allowedAttempts: OTP_ALLOWED_ATTEMPTS,
      signUpOnVerification: {
        getTempEmail: (phoneNumber) => `tmp+${phoneNumber}@destrabe.local`,
      },
    }),
  ],
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: true,
        defaultValue: 'CLIENT',
        input: false,
      },
      termsVersion: { type: 'string', required: false, input: false },
      termsAcceptedAt: { type: 'date', required: false, input: false },
      deletedAt: { type: 'date', required: false, input: false },
    },
  },
});

export const authHandler = toNodeHandler(auth.handler);
