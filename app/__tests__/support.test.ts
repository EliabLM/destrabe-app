import { afterEach, describe, expect, it, vi } from 'vitest';
import { supportNumber, supportUrl } from '../src/lib/support';

const urlWith = (number: string | undefined) => {
  vi.stubEnv('EXPO_PUBLIC_SUPPORT_WHATSAPP', number);
  return supportUrl('s2');
};

describe('contacto por WhatsApp (#250)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(['573000000000', '+57 300 000 0000', '+57-300-000-0000'])(
    'con el número %s abre el chat con la referencia del servicio',
    (number) => {
      const url = new URL(urlWith(number)!);

      expect(url.origin + url.pathname).toBe('https://wa.me/573000000000');
      expect(url.searchParams.get('text')).toBe(
        'Hola. Me reportaron por no llegar al servicio s2 y quiero contarles qué pasó.',
      );
    },
  );

  it.each([
    ['sin número', undefined],
    ['vacío', ''],
    ['sin el código de país', '3000000000'],
    ['con texto', 'pendiente'],
    ['demasiado largo', '5730000000001234'],
  ])('%s no hay enlace', (_case, number) => {
    expect(urlWith(number)).toBeNull();
  });

  it('sin servicio abre el chat sin mensaje', () => {
    vi.stubEnv('EXPO_PUBLIC_SUPPORT_WHATSAPP', '+57 300 000 0000');

    expect(supportUrl()).toBe('https://wa.me/573000000000');
    expect(supportNumber()).toBe('573000000000');
  });
});
