import { describe, it, expect, vi, beforeEach } from 'vitest';
import { captured } from './helpers/mockLogger';

vi.mock('../src/lib/logger', async (orig) =>
  (await import('./helpers/mockLogger')).withCapturedLogger(await orig()),
);

import { notifyClient } from '../src/lib/notifications';

/**
 * T5 — notifications stub (REQ-007), #66
 *
 * `notifyClient(service, event)` escribe un evento JSON con el logger del
 * proceso. Prueba unitaria: sin FCM ni IO.
 */

describe('notifyClient (REQ-007)', () => {
  beforeEach(() => {
    captured.clear();
  });

  it('logs event with serviceId and userId as JSON', () => {
    notifyClient({ id: 'svc-123', clientProfileId: 'cp-456' }, 'expired');

    const entries = captured.entries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      level: 30,
      module: 'notifications',
      event: 'expired',
      serviceId: 'svc-123',
      userId: 'cp-456',
    });
  });

  it('logs different events correctly', () => {
    notifyClient({ id: 'svc-789', clientProfileId: 'cp-999' }, 'status_change');

    expect(captured.entries()[0]).toMatchObject({
      event: 'status_change',
      serviceId: 'svc-789',
      userId: 'cp-999',
    });
  });

  it('does not throw when called', () => {
    expect(() =>
      notifyClient({ id: 'svc-1', clientProfileId: 'cp-1' }, 'test'),
    ).not.toThrow();
  });
});
