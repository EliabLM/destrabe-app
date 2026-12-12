import { TERMS_VERSION } from '@destrabe/shared';
import { api } from './api';

export interface VerifyOtpResponse {
  token: string;
  user: {
    id: string;
    phoneNumber: string;
    role: string;
  };
}

export async function otpSend(phoneNumber: string): Promise<void> {
  await api.post('/api/auth/phone-number/send-otp', { phoneNumber });
}

export async function otpVerify(
  phoneNumber: string,
  code: string,
): Promise<VerifyOtpResponse> {
  const res = await api.post<VerifyOtpResponse>(
    '/api/auth/phone-number/verify',
    {
      phoneNumber,
      code,
      acceptedTermsVersion: TERMS_VERSION,
    },
  );
  const token = res.headers['set-auth-token'];
  if (typeof token !== 'string' || !token) {
    throw new Error('La verificación no devolvió un token de sesión');
  }
  return { ...res.data, token };
}

export async function otpSignOut(): Promise<void> {
  await api.post('/api/auth/sign-out');
}
