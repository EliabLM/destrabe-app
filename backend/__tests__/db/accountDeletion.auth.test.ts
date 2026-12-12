import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { TERMS_VERSION } from '@destrabe/shared';
import { prisma, resetDb } from './helpers';
import { holdRow, race } from './race';
import { createApp } from '../../src/app';

const sent = vi.hoisted(() => ({ code: '' }));

vi.mock('../../src/lib/plivo', () => ({
  sendOtp: vi.fn(async (_phone: string, code: string) => {
    sent.code = code;
  }),
}));

const app = createApp();
const PHONE = '+573000000400';
const NEW_PHONE = '+573000000401';

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

async function sendOtp(phoneNumber: string) {
  await request(app)
    .post('/api/auth/phone-number/send-otp')
    .send({ phoneNumber })
    .expect(200);
  return sent.code;
}

const verify = (body: Record<string, unknown>, token?: string) => {
  const call = request(app).post('/api/auth/phone-number/verify');
  if (token) call.set('Authorization', `Bearer ${token}`);
  return call
    .send({ acceptedTermsVersion: TERMS_VERSION, ...body })
    .then((res) => res);
};

async function signIn() {
  const code = await sendOtp(PHONE);
  const res = await verify({ phoneNumber: PHONE, code });
  expect(res.status).toBe(200);
  return {
    token: res.body.token as string,
    userId: res.body.user.id as string,
  };
}

const deleteMe = (token: string) =>
  request(app)
    .delete('/api/me')
    .set('Authorization', `Bearer ${token}`)
    .then((res) => res);

const holdSession = (token: string) =>
  holdRow(
    (tx) =>
      tx.$queryRaw`SELECT id FROM "Session" WHERE token = ${token} FOR UPDATE`,
  );

const account = (userId: string) =>
  prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { sessions: true },
  });

const anonymized = {
  name: null,
  image: null,
  phoneNumber: null,
  sessions: [],
};

describe('#204: eliminar la cuenta a la vez que Better Auth la escribe', () => {
  it('ingresar con el borrado en curso no deja una sesión', async () => {
    const { token, userId } = await signIn();
    const code = await sendOtp(PHONE);
    const release = await holdSession(token);

    const [deletion] = await race(
      () => deleteMe(token),
      () => verify({ phoneNumber: PHONE, code }),
      release,
    );

    expect(deletion.status).toBe(204);
    expect(await account(userId)).toMatchObject(anonymized);
  });

  it('cambiar el nombre con el borrado en curso no lo guarda', async () => {
    const { token, userId } = await signIn();
    const release = await holdSession(token);

    const [deletion] = await race(
      () => deleteMe(token),
      () =>
        request(app)
          .post('/api/auth/update-user')
          .set('Authorization', `Bearer ${token}`)
          .send({ name: 'Ana', image: 'https://example.com/ana.jpg' })
          .then((res) => res),
      release,
    );

    expect(deletion.status).toBe(204);
    expect(await account(userId)).toMatchObject(anonymized);
  });

  it('cambiar el teléfono con el borrado en curso no lo guarda', async () => {
    const { token, userId } = await signIn();
    const code = await sendOtp(NEW_PHONE);
    const release = await holdSession(token);

    const [deletion] = await race(
      () => deleteMe(token),
      () =>
        verify(
          { phoneNumber: NEW_PHONE, code, updatePhoneNumber: true },
          token,
        ),
      release,
    );

    expect(deletion.status).toBe(204);
    expect(await account(userId)).toMatchObject(anonymized);
  });
});
