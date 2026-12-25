import { createPrismaClient } from '../../src/lib/prisma';

export const prisma = createPrismaClient();

const TABLES = [
  'Review',
  'Payment',
  'Message',
  'Quote',
  'Service',
  'OperatorProfile',
  'ClientProfile',
  'Verification',
  'Account',
  'Session',
  'User',
  'SmsSendLog',
] as const;

export async function resetDb() {
  const list = TABLES.map((t) => `"${t}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} CASCADE;`);
}

export async function seedUser(
  id: string,
  phoneNumber = `+57300${id.slice(-6).padStart(6, '0')}`,
): Promise<string> {
  await prisma.user.create({ data: { id, phoneNumber } });
  return id;
}

export async function paymentNotice(
  paymentId: string,
  status: 'CONFIRMED' | 'FAILED' = 'CONFIRMED',
) {
  const { reference, amount, currency } =
    await prisma.paymentAttempt.findFirstOrThrow({
      where: { paymentId },
      orderBy: { createdAt: 'desc' },
    });
  return {
    reference,
    transactionId: `tx-${reference}`,
    amount,
    currency,
    status,
  };
}
