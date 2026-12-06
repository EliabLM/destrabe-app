import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { TERMS_VERSION } from '@destrabe/shared';

// Better Auth corre de verdad sobre un adaptador en memoria; solo se
// reemplazan Postgres y el SMS (igual que auth.mobile.contract.test.ts).
const state = vi.hoisted(() => ({ code: '' }));
const authDb = vi.hoisted(() => ({
  user: [] as Record<string, unknown>[],
  session: [] as Record<string, unknown>[],
  account: [] as Record<string, unknown>[],
  verification: [] as Record<string, unknown>[],
}));
vi.mock('better-auth/adapters/prisma', async () => {
  const { memoryAdapter } = await import('better-auth/adapters/memory');
  return { prismaAdapter: () => memoryAdapter(authDb) };
});
vi.mock('../src/lib/plivo', () => ({
  sendOtp: vi.fn(async (_phone: string, code: string) => {
    state.code = code;
  }),
}));
vi.mock('../src/lib/prisma', () => ({ prisma: {} }));
vi.mock('../src/lib/smsGuard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/smsGuard')>()),
  checkSmsAllowed: vi.fn(async () => {}),
  reserveSmsSend: vi.fn(async () => {}),
}));

import { createApp } from '../src/app';

const app = createApp();
const phone = '+573001112299';

async function sendOtp() {
  await request(app)
    .post('/api/auth/phone-number/send-otp')
    .send({ phoneNumber: phone })
    .expect(200);
}
const verify = (extra: Record<string, unknown> = {}) =>
  request(app)
    .post('/api/auth/phone-number/verify')
    .send({ phoneNumber: phone, code: state.code, ...extra });

beforeEach(() => {
  for (const t of Object.values(authDb)) t.length = 0;
  state.code = '';
});

describe('aceptación de términos al registrarse (REQ-LEG-005)', () => {
  it('rechaza un teléfono nuevo sin versión, sin crear usuario ni gastar el OTP', async () => {
    await sendOtp();
    const res = await verify();
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('TERMS_NOT_ACCEPTED');
    expect(authDb.user).toHaveLength(0);

    // El mismo código sigue valiendo si ahora acepta.
    const ok = await verify({ acceptedTermsVersion: TERMS_VERSION });
    expect(ok.status).toBe(200);
  });

  it('rechaza una versión distinta de la vigente', async () => {
    await sendOtp();
    const res = await verify({ acceptedTermsVersion: '2000-01-01' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('TERMS_NOT_ACCEPTED');
    expect(authDb.user).toHaveLength(0);
  });

  it('guarda la versión y la fecha de aceptación del usuario nuevo', async () => {
    await sendOtp();
    const before = Date.now();
    const res = await verify({ acceptedTermsVersion: TERMS_VERSION });
    expect(res.status).toBe(200);
    expect(authDb.user).toHaveLength(1);
    const user = authDb.user[0];
    expect(user.termsVersion).toBe(TERMS_VERSION);
    expect(
      new Date(user.termsAcceptedAt as string).getTime(),
    ).toBeGreaterThanOrEqual(before);
  });

  it('un usuario existente entra sin enviar la versión', async () => {
    await sendOtp();
    await verify({ acceptedTermsVersion: TERMS_VERSION }).expect(200);
    await sendOtp();
    const res = await verify();
    expect(res.status).toBe(200);
    expect(authDb.user).toHaveLength(1);
  });
});
