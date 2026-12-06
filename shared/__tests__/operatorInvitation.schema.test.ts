import { describe, expect, it } from 'vitest';
import {
  issueOperatorInvitationSchema,
  redeemOperatorInvitationSchema,
} from '../src/schemas';

describe('invitaciones de operador', () => {
  it('acepta exclusivamente un teléfono E.164 estricto', () => {
    expect(
      issueOperatorInvitationSchema.parse({ phoneNumber: '+573012345678' }),
    ).toEqual({ phoneNumber: '+573012345678' });
    for (const phoneNumber of [
      '56912345678',
      '+0123',
      '+1',
      '+573 012345678',
      '+1234567890123456',
      '+56912345678',
      '+14155550123',
      '+572012345678',
      '+5730123456789',
    ]) {
      expect(
        issueOperatorInvitationSchema.safeParse({ phoneNumber }).success,
      ).toBe(false);
    }
    expect(
      issueOperatorInvitationSchema.safeParse({
        phoneNumber: '+573012345678',
        role: 'ADMIN',
      }).success,
    ).toBe(false);
  });
  it('solo acepta token hexadecimal de 256 bits, sin campos de autoridad', () => {
    expect(
      redeemOperatorInvitationSchema.safeParse({ token: 'a'.repeat(64) })
        .success,
    ).toBe(true);
    expect(
      redeemOperatorInvitationSchema.safeParse({
        token: 'a'.repeat(64),
        userId: 'other',
      }).success,
    ).toBe(false);
    expect(
      redeemOperatorInvitationSchema.safeParse({ token: 'short' }).success,
    ).toBe(false);
  });
});
