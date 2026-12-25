import { randomUUID } from 'node:crypto';
import type { PaymentAttempt, Prisma } from '@prisma/client';

export const PAYMENT_CURRENCY = 'COP';

export async function reuseOrCreateAttempt(
  tx: Prisma.TransactionClient,
  payment: { id: string; commission: number },
): Promise<PaymentAttempt> {
  const open = await tx.paymentAttempt.findFirst({
    where: { paymentId: payment.id, status: 'PENDING' },
  });
  if (open?.amount === payment.commission) return open;
  if (open) {
    await tx.paymentAttempt.update({
      where: { id: open.id },
      data: { status: 'CLOSED' },
    });
  }
  return tx.paymentAttempt.create({
    data: {
      paymentId: payment.id,
      reference: `reserva-${randomUUID()}`,
      amount: payment.commission,
      currency: PAYMENT_CURRENCY,
    },
  });
}

export async function closeOpenAttempts(
  tx: { paymentAttempt: Pick<Prisma.PaymentAttemptDelegate, 'updateMany'> },
  serviceId: string,
): Promise<void> {
  await tx.paymentAttempt.updateMany({
    where: { payment: { serviceId }, status: 'PENDING' },
    data: { status: 'CLOSED' },
  });
}
