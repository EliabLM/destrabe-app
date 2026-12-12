import { logger } from './logger';

const log = logger.child({ module: 'notifications' });

interface ServiceInfo {
  id: string;
  clientProfileId: string;
}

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
