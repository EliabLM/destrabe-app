import { screen, userEvent } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import {
  PENDING,
  openAdmin,
  page,
  useDecember25,
} from '../helpers/adminRefunds';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

const copy = jest.mocked(Clipboard.setStringAsync);
const ISSUE = 'POST /api/admin/operator-invitations';
const TOKEN = 'a1'.repeat(32);
const ISSUED: Reply = [
  201,
  {
    token: TOKEN,
    expiresAt: new Date(2026, 11, 26, 17, 0).toISOString(),
  },
];

const option = (name: string) => screen.getByRole('radio', { name });
const button = (name: string) => screen.getByRole('button', { name });
const phone = () => screen.getByLabelText('Celular del operador');

async function openInvitations(reply?: Reply) {
  const routes: Record<string, Reply> = { [PENDING]: page([]) };
  if (reply) routes[ISSUE] = reply;
  const api = fakeApi(routes);
  await openAdmin();
  await screen.findByText('No hay devoluciones pendientes');
  await userEvent.press(option('Invitaciones'));
  return { ...api, routes };
}

async function invite() {
  await userEvent.type(phone(), '3105550123');
  await userEvent.press(button('Crear invitación'));
}

describe('Administración: invitaciones de operador', () => {
  useDecember25();

  beforeEach(() => {
    copy.mockReset().mockResolvedValue(true);
  });

  it('solo invita a un celular colombiano completo', async () => {
    await openInvitations();
    expect(option('Invitaciones')).toBeChecked();
    expect(button('Crear invitación')).toBeDisabled();

    await userEvent.type(phone(), '6015550123');

    expect(button('Crear invitación')).toBeDisabled();
    expect(
      screen.getByText(
        'Ingrese un número celular colombiano de 10 dígitos, por ejemplo 300 482 1937.',
      ),
    ).toBeOnTheScreen();
  });

  it('muestra el código, hasta cuándo sirve y lo copia', async () => {
    const { bodies } = await openInvitations(ISSUED);

    await invite();

    expect(await screen.findByText(TOKEN)).toBeOnTheScreen();
    expect(bodies.at(-1)).toEqual({ phoneNumber: '+573105550123' });
    expect(screen.getByText('Invitación para 310 555 0123')).toBeOnTheScreen();
    expect(
      screen.getByText('Sirve hasta el 26 dic 2026 · 5:00 p. m.'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/no se vuelve a mostrar/)).toBeOnTheScreen();

    await userEvent.press(button('Copiar código'));

    expect(copy).toHaveBeenCalledWith(TOKEN);
    expect(await screen.findByText('Código copiado.')).toBeOnTheScreen();
  });

  it('si no puede copiarlo, dice cómo hacerlo', async () => {
    copy.mockResolvedValue(false);
    await openInvitations(ISSUED);
    await invite();
    await screen.findByText(TOKEN);

    await userEvent.press(button('Copiar código'));

    expect(
      await screen.findByText(
        'No pudimos copiarlo. Mantenga presionado el código para copiarlo.',
      ),
    ).toBeOnTheScreen();
  });

  it('al salir de la pestaña el código se borra', async () => {
    await openInvitations(ISSUED);
    await invite();
    await screen.findByText(TOKEN);

    await userEvent.press(option('Devoluciones'));
    await screen.findByText('No hay devoluciones pendientes');
    await userEvent.press(option('Invitaciones'));

    expect(screen.queryByText(TOKEN)).toBeNull();
    expect(phone()).toHaveDisplayValue('');
  });

  it('permite crear otra', async () => {
    await openInvitations(ISSUED);
    await invite();
    await screen.findByText(TOKEN);

    await userEvent.press(button('Crear otra invitación'));

    expect(screen.queryByText(TOKEN)).toBeNull();
    expect(phone()).toHaveDisplayValue('');
  });

  it('mientras la crea no se puede repetir', async () => {
    const { calls } = await openInvitations('pending');

    await invite();

    expect(button('Creando…')).toBeDisabled();
    expect(calls.filter((call) => call === ISSUE)).toHaveLength(1);
  });

  it.each([
    [
      [429, { code: 'RATE_LIMITED' }] as Reply,
      /Llegó al límite de invitaciones en 24 horas\. Inténtelo más tarde\./,
    ],
    ['offline' as Reply, /Revise su internet e inténtelo de nuevo\./],
  ])('explica el fallo %j y conserva el celular', async (reply, text) => {
    await openInvitations(reply);

    await invite();

    expect(await screen.findByText(text)).toBeOnTheScreen();
    expect(phone()).toHaveDisplayValue('310 555 0123');
    expect(button('Crear invitación')).toBeEnabled();
  });
});
