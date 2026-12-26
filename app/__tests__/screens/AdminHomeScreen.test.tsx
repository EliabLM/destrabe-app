import {
  fireEvent,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { authStore } from '../../src/stores/authStore';
import {
  DONE,
  PENDING,
  doneCase,
  openAdmin,
  page,
  recentCase,
  refundCase,
  useDecember25,
} from '../helpers/adminRefunds';
import { fakeApi, type Reply } from '../helpers/fakeApi';

const option = (name: string | RegExp) => screen.getByRole('radio', { name });
const button = (name: string) => screen.getByRole('button', { name });

describe('Administración: devoluciones', () => {
  useDecember25();

  it('abre en las pendientes, en el orden de la API y con su cantidad', async () => {
    fakeApi({ [PENDING]: page([refundCase(), recentCase]) });
    await openAdmin();

    expect(await screen.findByText('Caso #7f3k9q')).toBeOnTheScreen();
    expect(option('Devoluciones')).toBeChecked();
    expect(option('Pendientes · 2')).toBeChecked();
    expect(
      screen.getByText('Las más antiguas primero. Plazo: 3 días hábiles.'),
    ).toBeOnTheScreen();
    expect(
      screen.getAllByText(/^Caso #/).map((title) => title.props.children),
    ).toEqual(['Caso #7f3k9q', 'Caso #aaabbb']);
  });

  it('avisa cuáles pasaron el plazo', async () => {
    fakeApi({ [PENDING]: page([refundCase(), recentCase]) });
    await openAdmin();

    expect(await screen.findByText('Pasó el plazo')).toBeOnTheScreen();
    expect(screen.getByText('$12.000')).toBeOnTheScreen();
    expect(screen.getByText('Pago tardío')).toBeOnTheScreen();
    expect(
      screen.getByText('Pedida el 19 dic · vencía el 23 dic'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Devolución pendiente')).toBeOnTheScreen();
    expect(
      screen.getByText('Pedida hoy 4:01 p. m. · vence el 30 dic'),
    ).toBeOnTheScreen();
  });

  it('en las hechas muestra cuándo se hizo y la nota', async () => {
    fakeApi({ [PENDING]: page([refundCase()]), [DONE]: page([doneCase]) });
    await openAdmin();
    await screen.findByText('Caso #7f3k9q');

    await userEvent.press(option('Hechas'));

    expect(await screen.findByText('Caso #cccddd')).toBeOnTheScreen();
    expect(screen.getByText('Devuelta')).toBeOnTheScreen();
    expect(screen.getByText('Pedida el 16 dic')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Hecha el 17 dic · Nota: Nequi, confirmado por teléfono.',
      ),
    ).toBeOnTheScreen();
    expect(option('Pendientes · 1')).not.toBeChecked();
    expect(screen.queryByText('Caso #7f3k9q')).not.toBeOnTheScreen();
  });

  it('sin casos lo dice en cada lista', async () => {
    fakeApi({ [PENDING]: page([]), [DONE]: page([]) });
    await openAdmin();

    expect(
      await screen.findByText('No hay devoluciones pendientes'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Cuando haya una nueva, le llega un correo con el número del caso.',
      ),
    ).toBeOnTheScreen();
    expect(option('Pendientes · 0')).toBeChecked();

    await userEvent.press(option('Hechas'));

    expect(
      await screen.findByText('Todavía no hay devoluciones hechas'),
    ).toBeOnTheScreen();
  });

  it.each([
    ['offline' as Reply, 'Revise su internet e inténtelo de nuevo.'],
    [[500] as Reply, 'El servidor no respondió. Inténtelo más tarde.'],
  ])('si no carga (%j) lo explica y deja reintentar', async (reply, text) => {
    const routes: Record<string, Reply> = { [PENDING]: reply };
    fakeApi(routes);
    await openAdmin();

    expect(
      await screen.findByText('No pudimos cargar las devoluciones'),
    ).toBeOnTheScreen();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(option('Pendientes')).toBeChecked();

    routes[PENDING] = page([refundCase()]);
    await userEvent.press(button('Reintentar'));

    expect(await screen.findByText('Caso #7f3k9q')).toBeOnTheScreen();
  });

  it('con más de una página marca la cantidad con + y pide el resto', async () => {
    fakeApi({
      [PENDING]: page([refundCase()], 'a/b'),
      [`${PENDING}&cursor=a%2Fb`]: page([recentCase]),
    });
    await openAdmin();
    await screen.findByText('Caso #7f3k9q');
    expect(option('Pendientes · 1+')).toBeChecked();

    await fireEvent(screen.getByTestId('refund-cases'), 'endReached');

    expect(await screen.findByText('Caso #aaabbb')).toBeOnTheScreen();
    expect(option('Pendientes · 2')).toBeChecked();
  });
});

describe('Administración: sesión', () => {
  it('cerrar sesión pide confirmación', async () => {
    fakeApi({
      [PENDING]: page([]),
      'POST /api/auth/sign-out': [200, {}],
    });
    await openAdmin();
    await screen.findByText('No hay devoluciones pendientes');

    await userEvent.press(button('Cerrar sesión'));
    expect(screen.getByText('¿Cerrar sesión?')).toBeOnTheScreen();
    expect(authStore.getState().token).toBe('token-1');
    await userEvent.press(
      screen.getAllByRole('button', { name: 'Cerrar sesión' }).at(-1)!,
    );

    await waitFor(() => expect(authStore.getState().token).toBeNull());
  });
});
