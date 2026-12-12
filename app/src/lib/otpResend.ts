export const RESEND_COOLDOWN_SECONDS = 60;

export function resendSecondsLeft(
  sentAt: number,
  now: number,
  cooldown: number = RESEND_COOLDOWN_SECONDS,
): number {
  const left = Math.ceil((sentAt + cooldown * 1000 - now) / 1000);
  return Math.min(cooldown, Math.max(0, left));
}
