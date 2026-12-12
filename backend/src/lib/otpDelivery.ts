import { env } from './env';

export function isSmsProviderConfigured(): boolean {
  return Boolean(env.PLIVO_AUTH_ID && env.PLIVO_AUTH_TOKEN);
}

export function isOtpLogNumber(phone: string): boolean {
  return env.OTP_LOG_NUMBERS.includes(phone);
}

export function isOtpDeliveryRestricted(phone: string): boolean {
  return (
    env.NODE_ENV === 'production' &&
    !isSmsProviderConfigured() &&
    !isOtpLogNumber(phone)
  );
}
