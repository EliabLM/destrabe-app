import { AxiosError, type AxiosResponse } from 'axios';
import { api } from '../../src/lib/api';

type Answer = [number, unknown?, Record<string, string>?];

export type Reply =
  Answer | Promise<Answer> | 'offline' | 'pending' | 'timeout';

let unexpected: string[] = [];

afterEach(() => {
  const calls = unexpected;
  unexpected = [];
  if (calls.length > 0) {
    throw new Error(`Peticiones sin respuesta simulada: ${calls.join(', ')}`);
  }
});

const NO_PHOTOS: Reply = [
  200,
  { available: false, maxPerService: 3, maxBytes: 5 * 1024 * 1024 },
];

export function fakeApi(given: Record<string, Reply>) {
  const routes: Record<string, Reply> = {
    'GET /api/photos': NO_PHOTOS,
    ...given,
  };
  const calls: string[] = [];
  const bodies: unknown[] = [];
  api.defaults.adapter = async (config) => {
    const call = `${config.method?.toUpperCase()} ${config.url}`;
    calls.push(call);
    bodies.push(
      typeof config.data === 'string'
        ? JSON.parse(config.data)
        : (config.data ?? undefined),
    );
    const reply = routes[call];
    if (!reply) unexpected.push(call);
    if (!reply || reply === 'offline') {
      throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    }
    if (reply === 'pending') return new Promise<AxiosResponse>(() => {});
    if (reply === 'timeout') {
      await new Promise((resolve) => setTimeout(resolve, config.timeout));
      throw new AxiosError('timeout', 'ECONNABORTED', config);
    }
    const [status, data, headers = {}] = await reply;
    const response: AxiosResponse = {
      data,
      status,
      statusText: String(status),
      headers,
      config,
    };
    if (status >= 400) {
      throw new AxiosError(
        `HTTP ${status}`,
        'ERR_BAD_RESPONSE',
        config,
        null,
        response,
      );
    }
    return response;
  };
  return { calls, bodies };
}
