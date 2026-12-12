import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRequestLogger } from '../src/middleware/requestLogger';
import { errorHandler } from '../src/middleware/errorHandler';
import { maskPhonesInText } from '../src/lib/logger';
import { captureLogs } from './helpers/logCapture';

const PHONE = '+573001234567';
const OTP = '482913';
const TOKEN = 'bearer-secret-token-abc';
const COOKIE = 'better-auth.session_token=cookie-secret-xyz';

describe('log redaction (DCC-17)', () => {
  it('never writes the full phone, the OTP, tokens or cookies', async () => {
    const logs = captureLogs();
    const app = express();
    app.use(createRequestLogger(logs.logger));
    app.use(express.json());
    app.post('/api/auth/phone-number/verify', (req, res) => {
      req.log.info(
        {
          phoneNumber: req.body.phoneNumber,
          otp: req.body.code,
          headers: req.headers,
          user: { phone: req.body.phoneNumber, token: TOKEN },
        },
        'verifying',
      );
      res.json({ ok: true });
    });
    app.get('/fail', () => {
      throw new Error(`Argument phoneNumber: got "${PHONE}"`);
    });
    app.use(errorHandler);

    await request(app)
      .post(
        `/api/auth/phone-number/verify?phoneNumber=${encodeURIComponent(PHONE)}&code=${OTP}`,
      )
      .set('Authorization', `Bearer ${TOKEN}`)
      .set('Cookie', COOKIE)
      .send({ phoneNumber: PHONE, code: OTP });
    await request(app).get('/fail');

    const text = logs.text();
    expect(logs.entries().length).toBeGreaterThanOrEqual(3);
    expect(text).toContain('[REDACTED]');
    expect(text).toContain('+57******4567');
    for (const secret of [
      PHONE,
      '3001234567',
      OTP,
      TOKEN,
      'cookie-secret-xyz',
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it('masks phone-like numbers inside free text', () => {
    expect(maskPhonesInText(`call ${PHONE} or 3001234567`)).toBe(
      'call +57******4567 or 300***4567',
    );
  });

  it('redacts hyphenated headers at the top level of an event', () => {
    const logs = captureLogs();

    logs.logger.info(
      { 'set-cookie': [COOKIE], 'x-webhook-token': TOKEN },
      'headers',
    );
    logs.logger.child({ 'set-cookie': COOKIE }).info('bound');

    expect(logs.entries()).toMatchObject([
      { 'set-cookie': '[REDACTED]', 'x-webhook-token': '[REDACTED]' },
      { 'set-cookie': '[REDACTED]' },
    ]);
    expect(logs.text()).not.toContain('cookie-secret-xyz');
    expect(logs.text()).not.toContain(TOKEN);
  });

  it('masks a circular error property without changing the error', () => {
    const logs = captureLogs();
    const meta: Record<string, unknown> = {
      phone: PHONE,
      at: new Date(0),
      detail: PHONE,
    };
    meta.self = meta;
    const err = Object.assign(new Error('failed'), { meta });

    logs.logger.error({ err }, 'failed');

    expect(logs.entries()[0]).toMatchObject({
      err: {
        meta: {
          at: '1970-01-01T00:00:00.000Z',
          detail: '+57******4567',
          self: '[Circular]',
        },
      },
    });
    expect(logs.text()).not.toContain(PHONE);
    expect(meta.detail).toBe(PHONE);
  });
});
