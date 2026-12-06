/** Segundos de espera antes de poder reenviar el código (DCC-15). */
export const RESEND_COOLDOWN_SECONDS = 60;

/** Segundos que faltan para reenviar, entre 0 y `cooldown`. */
export function resendSecondsLeft(
  sentAt: number,
  now: number,
  cooldown: number = RESEND_COOLDOWN_SECONDS,
): number {
  const left = Math.ceil((sentAt + cooldown * 1000 - now) / 1000);
  return Math.min(cooldown, Math.max(0, left));
}
