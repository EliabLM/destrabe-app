export const RESEND_EMAILS_URL = 'https://api.resend.com/emails';
export const RESEND_TIMEOUT_MS = 10_000;

export interface Email {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}

export async function sendEmail(
  { apiKey, idempotencyKey, from, to, subject, text }: Email,
  signal?: AbortSignal,
): Promise<void> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, RESEND_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(RESEND_EMAILS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({ from, to, subject, text }),
      signal: signal
        ? AbortSignal.any([controller.signal, signal])
        : controller.signal,
    });
  } catch {
    throw new Error(
      timedOut
        ? `Resend request timeout after ${RESEND_TIMEOUT_MS} ms`
        : 'Resend request failed',
    );
  } finally {
    clearTimeout(timer);
  }

  await res.body?.cancel().catch(() => {});
  if (!res.ok) {
    throw new Error(`Resend responded with HTTP ${res.status}`);
  }
}
