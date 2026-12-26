import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RESEND_TIMEOUT_MS, sendEmail } from '../src/lib/resend';

const fetchMock = vi.fn();
const email = {
  apiKey: 're_marcador',
  from: 'avisos@example.com',
  to: 'admin@example.com',
  subject: 'Asunto',
  text: 'Texto',
  idempotencyKey: 'refund-case/caso-1',
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const hangUntilAborted = () =>
  fetchMock.mockImplementation(
    (_url, { signal }: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => {
        if (signal.aborted) reject(signal.reason);
        signal.addEventListener('abort', () => reject(signal.reason));
      }),
  );

describe('sendEmail (#248)', () => {
  it('envía una petición a Resend con la clave de idempotencia', async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"x"}', { status: 200 }));

    await sendEmail(email);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      Authorization: 'Bearer re_marcador',
      'Content-Type': 'application/json',
      'Idempotency-Key': 'refund-case/caso-1',
    });
    expect(JSON.parse(init.body)).toEqual({
      from: 'avisos@example.com',
      to: 'admin@example.com',
      subject: 'Asunto',
      text: 'Texto',
    });
  });

  it('un rechazo dice el estado HTTP, sin la respuesta de Resend', async () => {
    fetchMock.mockResolvedValue(
      new Response('admin@example.com no permitido', { status: 403 }),
    );

    await expect(sendEmail(email)).rejects.toThrow(
      /^Resend responded with HTTP 403$/,
    );
  });

  it('un fallo de red no copia el error original', async () => {
    fetchMock.mockRejectedValue(new Error('re_marcador'));

    await expect(sendEmail(email)).rejects.toThrow(/^Resend request failed$/);
  });

  it('corta la petición al vencer el tope', async () => {
    vi.useFakeTimers();
    hangUntilAborted();

    const sending = expect(sendEmail(email)).rejects.toThrow(
      `Resend request timeout after ${RESEND_TIMEOUT_MS} ms`,
    );
    await vi.advanceTimersByTimeAsync(RESEND_TIMEOUT_MS);
    await sending;
  });

  it('corta la petición cuando el backend se apaga', async () => {
    hangUntilAborted();
    const stopping = new AbortController();

    const sending = expect(sendEmail(email, stopping.signal)).rejects.toThrow(
      /^Resend request failed$/,
    );
    stopping.abort();
    await sending;
  });
});
