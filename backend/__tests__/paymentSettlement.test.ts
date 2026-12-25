import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  reopenFailedPayment,
  settlePendingPayment,
} from '../src/services/paymentSettlement';

const updateMany = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/prisma', () => ({
  prisma: { payment: { updateMany } },
}));

beforeEach(() => updateMany.mockReset());

describe('settlePendingPayment', () => {
  it('confirma un pago PENDING y devuelve true', async () => {
    updateMany.mockResolvedValue({ count: 1 });

    await expect(settlePendingPayment('pay-1', 'CONFIRMED')).resolves.toBe(
      true,
    );
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'pay-1', status: 'PENDING' },
      data: { status: 'CONFIRMED' },
    });
  });

  it('al rechazar solo cambia el estado', async () => {
    updateMany.mockResolvedValue({ count: 1 });

    await settlePendingPayment('pay-1', 'FAILED');

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'pay-1', status: 'PENDING' },
      data: { status: 'FAILED' },
    });
  });

  it('devuelve false si el pago ya no estaba PENDING', async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await expect(settlePendingPayment('pay-1', 'CONFIRMED')).resolves.toBe(
      false,
    );
  });
});

describe('reopenFailedPayment (#81)', () => {
  it('reabre un pago FAILED, sin tocar importes, y devuelve true', async () => {
    updateMany.mockResolvedValue({ count: 1 });

    await expect(reopenFailedPayment('pay-1')).resolves.toBe(true);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: 'pay-1',
        status: 'FAILED',
        service: { status: 'ACTIVE' },
      },
      data: { status: 'PENDING' },
    });
  });

  it('devuelve false si el pago ya no estaba FAILED', async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await expect(reopenFailedPayment('pay-1')).resolves.toBe(false);
  });
});
