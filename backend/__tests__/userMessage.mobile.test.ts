import { describe, expect, it } from 'vitest';
import { toUserMessage } from '../../app/src/lib/userMessage';

const http = (status: number, data?: unknown) => ({
  isAxiosError: true,
  message: `Request failed with status code ${status}`,
  response: { status, data },
});

describe('toUserMessage', () => {
  it('traduce los códigos del OTP', () => {
    expect(toUserMessage(http(403, { code: 'OTP_LOGIN_RESTRICTED' }))).toBe(
      'Por ahora el ingreso está limitado a cuentas de prueba.',
    );
    expect(toUserMessage(http(400, { code: 'INVALID_PHONE_NUMBER' }))).toMatch(
      /colombian/,
    );
    expect(toUserMessage(http(429, { code: 'TOO_MANY_OTP_REQUESTS' }))).toMatch(
      /Demasiados intentos/,
    );
    expect(toUserMessage(http(429, { code: 'SMS_DAILY_CAP_REACHED' }))).toMatch(
      /límite diario/,
    );
  });

  it('traduce códigos de dominio', () => {
    expect(toUserMessage(http(409, { code: 'OPERATOR_NOT_AVAILABLE' }))).toBe(
      'Debe estar disponible para enviar cotizaciones.',
    );
  });

  it('traduce los códigos de pago', () => {
    expect(toUserMessage(http(409, { code: 'PAYMENT_PENDING' }))).toMatch(
      /pago/,
    );
    expect(toUserMessage(http(409, { code: 'ALREADY_PROCESSED' }))).toMatch(
      /ya fue procesado/,
    );
    expect(toUserMessage(http(502, { code: 'PAYMENT_GATEWAY_ERROR' }))).toMatch(
      /pasarela de pagos/,
    );
  });

  it('código desconocido: nunca muestra el texto de Axios', () => {
    const msg = toUserMessage(http(409, { code: 'ALGO_NUEVO' }));
    expect(msg).not.toMatch(/status code|Request failed/);
    expect(msg.length).toBeGreaterThan(0);
  });

  it('usa el estado HTTP si no hay código y el fallback si no hay nada', () => {
    expect(toUserMessage(http(500))).toMatch(/servidor/);
    expect(toUserMessage(new Error('boom'), 'No se pudo crear')).toBe(
      'No se pudo crear',
    );
    expect(toUserMessage(new Error('boom'))).not.toMatch(/boom/);
  });

  it('error de red: Sin conexión', () => {
    const net = {
      isAxiosError: true,
      code: 'ERR_NETWORK',
      message: 'Network Error',
    };
    expect(toUserMessage(net)).toMatch(/^Sin conexión/);
  });

  it('los mensajes de sesión, permiso y cotización van en usted', () => {
    expect(toUserMessage(http(401))).toBe(
      'Su sesión expiró. Inicie sesión de nuevo.',
    );
    expect(toUserMessage(http(403))).toBe('No tiene permiso para hacer esto.');
    expect(toUserMessage(http(404))).toBe('No encontramos lo que busca.');
    expect(toUserMessage(http(409, { code: 'QUOTE_CHANGED' }))).toBe(
      'La cotización cambió. Revísela antes de aceptar.',
    );
  });

  it('los mensajes genéricos dicen qué pasó sin la palabra "error"', () => {
    expect(toUserMessage(http(500))).toBe(
      'El servidor no respondió. Inténtelo más tarde.',
    );
    expect(toUserMessage(http(500, { code: 'INTERNAL_ERROR' }))).toBe(
      'El servidor no respondió. Inténtelo más tarde.',
    );
    expect(toUserMessage(new Error('boom'))).toBe(
      'No pudimos hacerlo. Inténtelo de nuevo.',
    );
  });
});
