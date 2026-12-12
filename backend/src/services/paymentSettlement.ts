import { prisma } from '../lib/prisma';

export async function settlePendingPayment(
  paymentId: string,
  status: 'CONFIRMED' | 'FAILED',
  gatewayReference?: string,
): Promise<boolean> {
  const { count } = await prisma.payment.updateMany({
    where: { id: paymentId, status: 'PENDING' },
    data: {
      status,
      ...(gatewayReference ? { mpPaymentId: gatewayReference } : {}),
    },
  });
  return count === 1;
}

export async function reopenFailedPayment(paymentId: string): Promise<boolean> {
  const { count } = await prisma.payment.updateMany({
    where: { id: paymentId, status: 'FAILED', service: { status: 'ACTIVE' } },
    data: { status: 'PENDING', mpPaymentId: null },
  });
  return count === 1;
}
