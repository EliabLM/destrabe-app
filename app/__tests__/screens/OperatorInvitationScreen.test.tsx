import React from 'react';
import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import OperatorInvitationScreen from '../../src/screens/client/OperatorInvitationScreen';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

const CODE = 'a1'.repeat(32);
const REDEEM = 'POST /api/operator/invitations/redeem';
const ME = (role: UserRole): Reply => [
  200,
  { user: { id: 'u1', phoneNumber: '+573004821937', role } },
];

const field = () => screen.getByLabelText('Código de invitación');
const button = (name: string) => screen.getByRole('button', { name });
const type = (text: string) => userEvent.paste(field(), text);
const SYNC = 'Ya la canjeé: actualizar mi estado';

describe('Ser operador', () => {
  beforeEach(async () => {
    authStore.setState({
      token: 'token-1',
      user: { id: 'u1', phone: '+573004821937', role: UserRole.CLIENT },
      hydrated: true,
      profileReady: true,
    });
    await render(
      <NavigationContainer>
        <OperatorInvitationScreen />
      </NavigationContainer>,
    );
  });

  it('sin código no se puede canjear', async () => {
    expect(
      screen.getByText('¿Tiene una invitación para ser operador?'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Son 64 caracteres. Vence 24 horas después de enviado.'),
    ).toBeOnTheScreen();
    expect(button('Canjear invitación')).toBeDisabled();
  });

  it('avisa si el código está mal antes de canjearlo', async () => {
    await type(CODE.slice(1));

    expect(
      screen.getByText(
        'Revise el código: son 64 caracteres, solo números y letras de la a a la f.',
      ),
    ).toBeOnTheScreen();
    expect(button('Canjear invitación')).toBeDisabled();
  });

  it('con un código completo lo dice y deja canjear', async () => {
    await type(`  ${CODE} `);

    expect(
      screen.getByText('Código completo. Ya puede canjearlo.'),
    ).toBeOnTheScreen();
    expect(button('Canjear invitación')).toBeEnabled();
  });

  it('mientras canjea no se puede repetir', async () => {
    const { calls, bodies } = fakeApi({ [REDEEM]: 'pending' });
    await type(CODE);

    await userEvent.press(button('Canjear invitación'));

    expect(button('Canjeando…')).toBeDisabled();
    expect(button(SYNC)).toBeDisabled();
    expect(calls).toEqual([REDEEM]);
    expect(bodies).toEqual([{ token: CODE }]);
  });

  it('al canjearlo queda como operador', async () => {
    fakeApi({
      [REDEEM]: [200, { redeemed: true }],
      'GET /api/me': ME(UserRole.OPERATOR),
    });
    await type(CODE);

    await userEvent.press(button('Canjear invitación'));

    await waitFor(() =>
      expect(authStore.getState().user?.role).toBe(UserRole.OPERATOR),
    );
  });

  it.each([
    [
      [400, { code: 'INVALID_INVITATION' }] as Reply,
      'El código no sirve',
      'Puede estar vencido, ya usado o ser de otro celular. Pida una invitación nueva.',
    ],
    [
      [429, { code: 'RATE_LIMITED' }] as Reply,
      'Demasiados intentos',
      'Espere una hora antes de volver a intentarlo.',
    ],
    [
      'offline' as Reply,
      'No se pudo completar',
      `Revise su internet e inténtelo de nuevo. Si ya la canjeó, toque "${SYNC}".`,
    ],
    [
      [500] as Reply,
      'No se pudo completar',
      `Revise su invitación o vuelva a intentarlo. Si ya la canjeó, toque "${SYNC}".`,
    ],
  ])('explica el fallo %j y borra el código', async (reply, title, text) => {
    fakeApi({ [REDEEM]: reply });
    await type(CODE);

    await userEvent.press(button('Canjear invitación'));

    expect(await screen.findByText(title)).toBeOnTheScreen();
    expect(screen.getByText(text)).toBeOnTheScreen();
    await userEvent.press(button('Entendido'));
    expect(screen.queryByText(title)).not.toBeOnTheScreen();
    expect(field()).toHaveDisplayValue('');
  });

  it('al actualizar el estado, si sigue como cliente lo dice', async () => {
    fakeApi({ 'GET /api/me': ME(UserRole.CLIENT) });

    await userEvent.press(button(SYNC));

    expect(
      await screen.findByText('Su cuenta sigue como cliente'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Si tiene un código sin usar, canjéelo.'),
    ).toBeOnTheScreen();
  });

  it('si no puede actualizar el estado, lo dice', async () => {
    fakeApi({ 'GET /api/me': 'offline' });

    await userEvent.press(button(SYNC));

    expect(await screen.findByText('Sin confirmación')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'No pudimos confirmar su estado. Inténtelo de nuevo cuando vuelva la conexión.',
      ),
    ).toBeOnTheScreen();
  });

  it('al actualizar el estado ya como operador, entra', async () => {
    fakeApi({ 'GET /api/me': ME(UserRole.OPERATOR) });

    await userEvent.press(button(SYNC));

    await waitFor(() =>
      expect(authStore.getState().user?.role).toBe(UserRole.OPERATOR),
    );
  });
});
