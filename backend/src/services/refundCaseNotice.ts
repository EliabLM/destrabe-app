import { env } from '../lib/env';
import { logger } from '../lib/logger';
import { prisma } from '../lib/prisma';
import { sendEmail } from '../lib/resend';

const log = logger.child({ module: 'refundCaseNotice' });

export const NOTICE_RETRY_MINUTES = [1, 5, 30, 120, 720] as const;
export const NOTICE_MAX_ATTEMPTS = NOTICE_RETRY_MINUTES.length + 1;
export const NOTICE_BATCH = 20;

export interface NoticeOptions {
  clock?: () => Date;
  signal?: AbortSignal;
}

function nextAttemptAt(attempt: number, now: Date): Date {
  const minutes =
    NOTICE_RETRY_MINUTES[Math.min(attempt, NOTICE_RETRY_MINUTES.length) - 1];
  return new Date(now.getTime() + minutes * 60_000);
}

async function claimNotice(
  refundCaseId: string,
  previousAttempts: number | null,
  now: Date,
): Promise<boolean> {
  const attempt = (previousAttempts ?? 0) + 1;
  const next = {
    attempts: attempt,
    nextAttemptAt: nextAttemptAt(attempt, now),
  };
  const { count } =
    previousAttempts === null
      ? await prisma.refundCaseNotice.createMany({
          data: [{ refundCaseId, ...next, createdAt: now }],
          skipDuplicates: true,
        })
      : await prisma.refundCaseNotice.updateMany({
          where: { refundCaseId, sentAt: null, attempts: previousAttempts },
          data: next,
        });
  return count === 1;
}

async function deliver(
  refundCaseId: string,
  signal?: AbortSignal,
): Promise<void> {
  const {
    RESEND_API_KEY: apiKey,
    REFUND_NOTICE_FROM: from,
    REFUND_NOTICE_TO: to,
  } = env;
  if (!apiKey || !from || !to) {
    log.info(
      { event: 'refund_case_notice', refundCaseId },
      'new refund case (email is not configured)',
    );
    return;
  }
  await sendEmail(
    {
      apiKey,
      from,
      to,
      subject: `Devolución nueva: caso ${refundCaseId}`,
      text: `Hay una devolución nueva por hacer. Número del caso: ${refundCaseId}`,
      idempotencyKey: `refund-case/${refundCaseId}`,
    },
    signal,
  );
}

function logFailure(refundCaseId: string, attempts: number, err: unknown) {
  const reason = err instanceof Error ? err.message : 'unknown';
  if (attempts >= NOTICE_MAX_ATTEMPTS) {
    log.error(
      { event: 'refund_case_notice_gave_up', refundCaseId, attempts, reason },
      'refund case notice will not be retried',
    );
    return;
  }
  log.warn(
    { event: 'refund_case_notice_failed', refundCaseId, attempts, reason },
    'refund case notice failed',
  );
}

export async function sendRefundCaseNotices({
  clock = () => new Date(),
  signal,
}: NoticeOptions = {}): Promise<number> {
  if (signal?.aborted) return 0;
  const due = await prisma.refundCase.findMany({
    where: {
      status: 'PENDING',
      OR: [
        { notice: { is: null } },
        {
          notice: {
            is: {
              sentAt: null,
              attempts: { lt: NOTICE_MAX_ATTEMPTS },
              nextAttemptAt: { lte: clock() },
            },
          },
        },
      ],
    },
    orderBy: { createdAt: 'asc' },
    take: NOTICE_BATCH,
    select: { id: true, notice: { select: { attempts: true } } },
  });

  let sent = 0;
  for (const { id, notice } of due) {
    if (signal?.aborted) break;
    const previousAttempts = notice?.attempts ?? null;
    if (!(await claimNotice(id, previousAttempts, clock()))) continue;
    try {
      await deliver(id, signal);
    } catch (err) {
      logFailure(id, (previousAttempts ?? 0) + 1, err);
      continue;
    }
    await prisma.refundCaseNotice.update({
      where: { refundCaseId: id },
      data: { sentAt: clock() },
    });
    sent += 1;
  }
  return sent;
}
