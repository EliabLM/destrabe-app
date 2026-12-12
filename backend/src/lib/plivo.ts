import { env } from './env';
import { logger } from './logger';
import { maskPhone } from './logMask';
import { isOtpLogNumber, isSmsProviderConfigured } from './otpDelivery';

const log = logger.child({ module: 'plivo' });

export const PLIVO_API_BASE = 'https://api.plivo.com/v1';
export const PLIVO_TIMEOUT_MS = 10_000;

export async function sendSms(dst: string, text: string): Promise<void> {
  const authId = env.PLIVO_AUTH_ID;
  const authToken = env.PLIVO_AUTH_TOKEN;
  if (!authId || !authToken) {
    throw new Error('Plivo credentials are not configured');
  }

  const url = `${PLIVO_API_BASE}/Account/${encodeURIComponent(authId)}/Message/`;
  const basic = Buffer.from(`${authId}:${authToken}`).toString('base64');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PLIVO_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ src: env.PLIVO_PHONE_NUMBER, dst, text }),
      signal: controller.signal,
    });
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error(`Plivo request timeout after ${PLIVO_TIMEOUT_MS} ms`);
    }
    throw new Error('Plivo request failed', { cause: err });
  } finally {
    clearTimeout(timer);
  }

  await res.body?.cancel().catch(() => {});
  if (!res.ok) {
    throw new Error(`Plivo responded with HTTP ${res.status}`);
  }
}

export async function sendOtp(phone: string, code: string): Promise<void> {
  if (isOtpLogNumber(phone)) {
    log.info(
      { phoneMasked: maskPhone(phone), demoCode: code },
      '[otp-demo] OTP logged for demo number',
    );
    return;
  }
  if (!isSmsProviderConfigured()) {
    if (env.NODE_ENV === 'production') {
      throw new Error('Plivo credentials are not configured');
    }
    log.info(
      { phoneMasked: maskPhone(phone), devCode: code },
      '[dev] OTP logged (no SMS provider configured)',
    );
    return;
  }
  await sendSms(phone, `destrabe: su código es ${code}. Vence en 5 min.`);
}
