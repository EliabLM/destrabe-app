import { describe, expect, it, vi } from 'vitest';
import { TERMS_VERSION } from '@destrabe/shared';
import { otpVerify } from '../../app/src/lib/apiAuth';
import { deleteAccount } from '../../app/src/lib/apiMe';
import {
  canRequestOtp,
  legalUrl,
  TERMS_REQUIRED_MESSAGE,
} from '../../app/src/lib/legal';

const post = vi.hoisted(() => vi.fn());
const del = vi.hoisted(() => vi.fn());
vi.mock('../../app/src/lib/api', () => ({ api: { post, delete: del } }));

describe('aceptación de términos en la app (REQ-LEG-010)', () => {
  it('no deja pedir el OTP sin marcar la casilla', () => {
    expect(canRequestOtp(false)).toBe(false);
    expect(canRequestOtp(true)).toBe(true);
    expect(TERMS_REQUIRED_MESSAGE).toMatch(/aceptar/i);
  });

  it('arma la URL pública de cada texto sin doble barra', () => {
    expect(legalUrl('https://api.destrabe.test/', 'privacidad')).toBe(
      'https://api.destrabe.test/legal/privacidad',
    );
    expect(legalUrl('https://api.destrabe.test', 'terminos')).toBe(
      'https://api.destrabe.test/legal/terminos',
    );
  });

  it('manda la versión vigente al verificar el OTP', async () => {
    post.mockResolvedValue({
      data: { user: { id: 'u', phoneNumber: '+573001112233', role: 'CLIENT' } },
      headers: { 'set-auth-token': 'tok' },
    });
    await otpVerify('+573001112233', '123456');
    expect(post).toHaveBeenCalledWith('/api/auth/phone-number/verify', {
      phoneNumber: '+573001112233',
      code: '123456',
      acceptedTermsVersion: TERMS_VERSION,
    });
  });

  it('deleteAccount llama DELETE /api/me', async () => {
    del.mockResolvedValue({ status: 204 });
    await deleteAccount();
    expect(del).toHaveBeenCalledWith('/api/me');
  });
});
