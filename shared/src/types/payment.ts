export const PAYMENT_DEADLINE_MINUTES = 10;

export enum PaymentStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

export type WebhookEventStatus = 'CONFIRMED' | 'FAILED';

export const CLIENT_REFUND_WINDOW_MINUTES = 5;

export const NO_SHOW_MARGIN_MINUTES = 15;
export const NO_SHOW_DEFAULT_ARRIVAL_MINUTES = 30;
