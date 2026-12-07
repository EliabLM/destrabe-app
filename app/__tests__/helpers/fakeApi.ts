// La API simulada de las pruebas de pantalla. Se cambia el adaptador de axios:
// las funciones `api*.ts` y sus interceptores corren de verdad.
import { AxiosError, type AxiosResponse } from 'axios';
import { api } from '../../src/lib/api';

/**
 * `[estado, cuerpo, cabeceras]`, `'offline'` para una petición sin respuesta o
 * `'pending'` para una que sigue en camino.
 */
export type Reply =
  [number, unknown?, Record<string, string>?] | 'offline' | 'pending';

let unexpected: string[] = [];

afterEach(() => {
  const calls = unexpected;
  unexpected = [];
  if (calls.length > 0) {
    throw new Error(`Peticiones sin respuesta simulada: ${calls.join(', ')}`);
  }
});

/**
 * Responde por `"MÉTODO /ruta"` y devuelve las peticiones hechas y sus cuerpos.
 */
export function fakeApi(routes: Record<string, Reply>) {
  const calls: string[] = [];
  const bodies: unknown[] = [];
  api.defaults.adapter = async (config) => {
    const call = `${config.method?.toUpperCase()} ${config.url}`;
    calls.push(call);
    bodies.push(config.data ? JSON.parse(config.data as string) : undefined);
    const reply = routes[call];
    if (!reply) unexpected.push(call);
    if (!reply || reply === 'offline') {
      throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    }
    if (reply === 'pending') return new Promise<AxiosResponse>(() => {});
    const [status, data, headers = {}] = reply;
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
