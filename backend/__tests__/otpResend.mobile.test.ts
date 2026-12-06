import { describe, expect, it } from 'vitest';
import { resendSecondsLeft } from '../../app/src/lib/otpResend';

describe('resendSecondsLeft', () => {
  it('recién enviado: 60 s', () => {
    expect(resendSecondsLeft(1_000, 1_000)).toBe(60);
  });
  it('cuenta atrás redondeando hacia arriba', () => {
    expect(resendSecondsLeft(0, 1_500)).toBe(59);
    expect(resendSecondsLeft(0, 59_001)).toBe(1);
  });
  it('a los 60 s o más: 0', () => {
    expect(resendSecondsLeft(0, 60_000)).toBe(0);
    expect(resendSecondsLeft(0, 120_000)).toBe(0);
  });
  it('un reloj atrasado no pasa de 60', () => {
    expect(resendSecondsLeft(5_000, 1_000)).toBe(60);
  });
});
