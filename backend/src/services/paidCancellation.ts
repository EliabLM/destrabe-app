import {
  CLIENT_REFUND_WINDOW_MINUTES,
  type RefundOutcome,
} from '@destrabe/shared';

export type CancellingRole = 'CLIENT' | 'OPERATOR';

export interface RefundDecision {
  refund: RefundOutcome;
  refundAmount: number;
  refundableUntil: Date | null;
}

export function refundDecision(input: {
  role: CancellingRole;
  confirmedAt: Date;
  now: Date;
  amount: number;
}): RefundDecision {
  if (input.role === 'OPERATOR') {
    return {
      refund: 'FULL',
      refundAmount: input.amount,
      refundableUntil: null,
    };
  }
  const refundableUntil = new Date(
    input.confirmedAt.getTime() + CLIENT_REFUND_WINDOW_MINUTES * 60_000,
  );
  return input.now.getTime() <= refundableUntil.getTime()
    ? { refund: 'FULL', refundAmount: input.amount, refundableUntil }
    : { refund: 'NONE', refundAmount: 0, refundableUntil };
}
