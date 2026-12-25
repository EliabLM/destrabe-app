import { prisma } from '../lib/prisma';

export async function settlePendingPayment(
  paymentId: string,
  status: 'CONFIRMED' | 'FAILED',
): Promise<boolean> {
  const { count } = await prisma.payment.updateMany({
    where: { id: paymentId, status: 'PENDING' },
    data: { status },
  });
  return count === 1;
}

export async function reopenFailedPayment(paymentId: string): Promise<boolean> {
  const { count } = await prisma.payment.updateMany({
    where: { id: paymentId, status: 'FAILED', service: { status: 'ACTIVE' } },
    data: { status: 'PENDING' },
  });
  return count === 1;
}
