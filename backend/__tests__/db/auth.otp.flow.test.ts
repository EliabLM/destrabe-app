import { TERMS_VERSION } from '@destrabe/shared';
import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  beforeEach,
  afterAll,
} from 'vitest';
import request from 'supertest';
import { createPrismaClient } from '../../src/lib/prisma';

process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://destrabe:destrabe@localhost:5432/destrabe_db';

const { capturedSendOtps, sendOtpMock } = vi.hoisted(() => ({
  capturedSendOtps: [] as { phoneNumber: string; code: string }[],
  sendOtpMock: vi.fn(async (phoneNumber: string, code: string) => {
    capturedSendOtps.push({ phoneNumber, code });
  }),
}));

vi.mock('../../src/lib/plivo', () => ({ sendOtp: sendOtpMock }));

const cleanupPrisma = createPrismaClient();

const AUTH_TABLES = [
  'Message',
  'ClientProfile',
  'OperatorProfile',
  'Session',
  'Account',
  'Verification',
  'User',
  'SmsSendLog',
] as const;

async function truncateAuthTables() {
  const list = AUTH_TABLES.map((t) => `"${t}"`).join(', ');
  await cleanupPrisma.$executeRawUnsafe(`TRUNCATE ${list} CASCADE;`);
}

beforeAll(async () => {
  await cleanupPrisma.$connect();
  await truncateAuthTables();
});

beforeEach(async () => {
  await truncateAuthTables();
  capturedSendOtps.length = 0;
  sendOtpMock.mockClear();
});

afterAll(async () => {
  await truncateAuthTables();
  await cleanupPrisma.$disconnect();
});

import { createApp } from '../../src/app';

const TEST_PHONE = '+573001234599';

describe('Flujo OTP end-to-end (REQ-006, REQ-007, REQ-010 — T9)', () => {
  it('send-otp → 2xx y captura el OTP vía mock de Plivo (REQ-006/010)', async () => {
    const app = createApp();
    const res = await request(app)
      .post('/api/auth/phone-number/send-otp')
      .send({ phoneNumber: TEST_PHONE });

    expect(res.status).toBeGreaterThanOrEqual(200);
    expect(res.status).toBeLessThan(300);

    expect(sendOtpMock).toHaveBeenCalledTimes(1);
    expect(sendOtpMock).toHaveBeenCalledWith(TEST_PHONE, expect.any(String));
    const captured = capturedSendOtps.find((o) => o.phoneNumber === TEST_PHONE);
    expect(captured).toBeDefined();
    expect(captured!.code).toMatch(/^\d{6}$/);
  });

  it('flujo completo send → verify → get-session (REQ-007)', async () => {
    const agent = request.agent(createApp());

    const sendRes = await agent
      .post('/api/auth/phone-number/send-otp')
      .send({ phoneNumber: TEST_PHONE });
    expect(sendRes.status).toBeLessThan(300);
    expect(capturedSendOtps.length).toBeGreaterThan(0);
    const code = capturedSendOtps[capturedSendOtps.length - 1].code;
    expect(code).toMatch(/^\d{6}$/);

    const verifyRes = await agent.post('/api/auth/phone-number/verify').send({
      acceptedTermsVersion: TERMS_VERSION,
      phoneNumber: TEST_PHONE,
      code,
    });

    expect(verifyRes.status).toBeGreaterThanOrEqual(200);
    expect(verifyRes.status).toBeLessThan(300);
    const setCookie = verifyRes.headers['set-cookie'];
    expect(setCookie).toBeDefined();
    const cookieHeader = Array.isArray(setCookie)
      ? set_cookie_join(setCookie)
      : setCookie;
    expect(cookieHeader).toMatch(/session_token/i);

    const sessionRes = await agent.get('/api/auth/get-session');
    expect(sessionRes.status).toBe(200);
    expect(sessionRes.body).not.toBeNull();
    expect(sessionRes.body.user).toBeDefined();
    expect(sessionRes.body.user.phoneNumber).toBe(TEST_PHONE);
    expect(sessionRes.body.user.role).toBe('CLIENT');
  });

  it('rutas públicas Better Auth no permiten elevar role por OTP ni update-user', async () => {
    const agent = request.agent(createApp());
    await agent
      .post('/api/auth/phone-number/send-otp')
      .send({ phoneNumber: TEST_PHONE });
    const code = capturedSendOtps[capturedSendOtps.length - 1].code;
    const verified = await agent.post('/api/auth/phone-number/verify').send({
      acceptedTermsVersion: TERMS_VERSION,
      phoneNumber: TEST_PHONE,
      code,
      role: 'ADMIN',
    });
    expect(verified.status).toBeLessThan(300);
    const updated = await agent
      .post('/api/auth/update-user')
      .send({ role: 'ADMIN', name: 'Test' });
    expect(updated.status).toBeLessThan(500);
    const user = await cleanupPrisma.user.findUniqueOrThrow({
      where: { phoneNumber: TEST_PHONE },
    });
    expect(user.role).toBe('CLIENT');
  });

  it('get-session sin cookie → null (no autenticado)', async () => {
    const app = createApp();
    const res = await request(app).get('/api/auth/get-session');
    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
  });

  it('sign-out limpia la cookie y la sesión queda null (REQ-010)', async () => {
    const agent = request.agent(createApp());

    await agent
      .post('/api/auth/phone-number/send-otp')
      .send({ phoneNumber: TEST_PHONE });
    const code = capturedSendOtps[capturedSendOtps.length - 1].code;
    const verifyRes = await agent.post('/api/auth/phone-number/verify').send({
      acceptedTermsVersion: TERMS_VERSION,
      phoneNumber: TEST_PHONE,
      code,
    });
    expect(verifyRes.status).toBeLessThan(300);

    const before = await agent.get('/api/auth/get-session');
    expect(before.body?.user).toBeDefined();

    const signOutRes = await agent.post('/api/auth/sign-out');
    expect(signOutRes.status).toBeLessThan(300);
    const setCookie = signOutRes.headers['set-cookie'];
    expect(setCookie).toBeDefined();
    const cookieHeader = Array.isArray(setCookie)
      ? set_cookie_join(setCookie)
      : setCookie;
    expect(cookieHeader.toLowerCase()).toMatch(/max-age=0|expires=/);

    const after = await agent.get('/api/auth/get-session');
    expect(after.status).toBe(200);
    expect(after.body).toBeNull();
  });
});

function set_cookie_join(arr: string[]): string {
  return arr.join('; ');
}
