/**
 * Notification stub (REQ-007 / design §D6).
 *
 * `notifyClient(service, event)` logs a structured event with the JSON logger.
 * Log-only for MVP — no FCM installed. Interface stable for future
 * push notification integration without changing the worker.
 *
 * Usage:
 *   notifyClient(service, 'expired');
 *   // → {"level":30,"module":"notifications","event":"expired","serviceId":"...","userId":"..."}
 */

import { logger } from './logger';

const log = logger.child({ module: 'notifications' });

interface ServiceInfo {
  id: string;
  clientProfileId: string;
}

/**
 * Log a notification event for a service.
 *
 * @param service  - Service object (must have `id` and `clientProfileId`)
 * @param event    - Event name (e.g. 'expired', 'status_change')
 */
export function notifyClient(service: ServiceInfo, event: string): void {
  log.info(
    {
      event,
      serviceId: service.id,
      userId: service.clientProfileId,
    },
    'client notification',
  );
}
