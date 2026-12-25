import { describe, expect, it } from 'vitest';
import { PaymentStatus, ServiceStatus } from '@destrabe/shared';
import { PAYMENT_STATUS, SERVICE_STATUS } from '../src/lib/status';

describe('estados del servicio y del pago (#130)', () => {
  it('cada estado del servicio tiene etiqueta en español y color', () => {
    expect(SERVICE_STATUS).toEqual({
      PENDING: { label: 'Pendiente', variant: 'warning' },
      QUOTED: { label: 'Cotizado', variant: 'info' },
      AWAITING_PAYMENT: { label: 'Por confirmar', variant: 'warning' },
      ACTIVE: { label: 'Activo', variant: 'success' },
      COMPLETED: { label: 'Completado', variant: 'neutral' },
      CANCELLED: { label: 'Cancelado', variant: 'danger' },
    });
  });

  it('cada estado del pago tiene etiqueta en español y color', () => {
    expect(PAYMENT_STATUS).toEqual({
      PENDING: { label: 'Pago pendiente', variant: 'warning' },
      CONFIRMED: { label: 'Pago confirmado', variant: 'success' },
      FAILED: { label: 'Pago rechazado', variant: 'danger' },
      CANCELLED: { label: 'Pago cancelado', variant: 'neutral' },
      REFUNDED: { label: 'Pago reembolsado', variant: 'neutral' },
    });
  });

  it('no deja sin etiqueta ningún estado que envíe el backend', () => {
    for (const status of Object.values(ServiceStatus)) {
      expect(SERVICE_STATUS).toHaveProperty(status);
    }
    for (const status of Object.values(PaymentStatus)) {
      expect(PAYMENT_STATUS).toHaveProperty(status);
    }
  });
});
