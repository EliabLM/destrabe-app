import { describe, it, expect, vi } from 'vitest';

const { envMock, sendOtpMock } = vi.hoisted(() => ({
  envMock: {
    BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-32chars',
    BETTER_AUTH_URL: 'http://localhost:3000',
  },
  sendOtpMock: vi.fn(),
}));

vi.mock('../src/lib/env', () => ({ env: envMock }));
vi.mock('../src/lib/prisma', () => ({ prisma: {} }));
vi.mock('../src/lib/plivo', () => ({ sendOtp: sendOtpMock }));

import { auth, authHandler } from '../src/lib/auth';

describe('auth.ts config (REQ-003)', () => {
  it('exports an auth instance with a function handler', () => {
    expect(auth).toBeDefined();
    expect(typeof auth.handler).toBe('function');
  });

  it('exposes phoneNumber plugin methods on auth.api', () => {
    expect(typeof auth.api.sendPhoneNumberOTP).toBe('function');
    expect(typeof auth.api.verifyPhoneNumber).toBe('function');
  });

  it('exports authHandler as a Node-style request handler function', () => {
    expect(typeof authHandler).toBe('function');
  });
});
