import { describe, expect, it } from 'vitest';
import {
  PaymentStatus,
  ServiceStatus,
  refundCaseReasonSchema,
} from '@destrabe/shared';
import {
  PAYMENT_STATUS,
  REFUND_REASON,
  REFUND_STATUS,
  SERVICE_STATUS,
} from '../src/lib/status';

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

  it('cada devolución tiene estado y motivo en español (#249)', () => {
    expect(REFUND_STATUS).toEqual({
      PENDING: { label: 'Devolución pendiente', variant: 'warning' },
      OVERDUE: { label: 'Pasó el plazo', variant: 'danger' },
      DONE: { label: 'Devuelta', variant: 'success' },
    });
    for (const reason of refundCaseReasonSchema.options) {
      expect(REFUND_REASON).toHaveProperty(reason);
    }
  });
});
