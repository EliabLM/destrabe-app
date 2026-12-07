import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { RootNavigator } from '../../src/navigation/RootStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

const SEND = 'POST /api/auth/phone-number/send-otp';
const VERIFY = 'POST /api/auth/phone-number/verify';
const TOKEN: Reply = [200, {}, { 'set-auth-token': 'token-1' }];

const field = () => screen.getByLabelText('Código de verificación');
const verify = () => screen.getByRole('button', { name: 'Verificar' });

/** Llega a la pantalla del código como lo hace una persona. */
async function open(routes: Record<string, Reply> = {}) {
  const api = fakeApi({ [SEND]: [200, {}], ...routes });
  await render(
    <NavigationContainer>
      <RootNavigator />
    </NavigationContainer>,
  );
  await userEvent.type(
    screen.getByLabelText('Número de celular'),
    '3004821937',
  );
  await userEvent.press(screen.getByRole('checkbox'));
  await userEvent.press(screen.getByRole('button', { name: 'Enviar código' }));
  await screen.findByText('Escriba el código');
  return api;
}

/**
 * Adelanta la hora la espera del reenvío y espera el siguiente tic del reloj.
 * Sin temporizadores falsos: con ellos Jest se queda colgado en esta pantalla.
 */
async function skipResendWait() {
  const later = Date.now() + 60_000;
  jest.spyOn(Date, 'now').mockReturnValue(later);
  await screen.findByRole('button', { name: 'Reenviar código' });
}

describe('Ingreso · código', () => {
  beforeEach(() => {
    authStore.setState({ token: null, user: null, hydrated: true });
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('dice a qué número se envió y deja cambiarlo', async () => {
    await open();

    expect(screen.getByText('+57 300 482 1937')).toBeOnTheScreen();
    expect(
      screen.getByText('Son 6 dígitos. Vence en unos minutos.'),
    ).toBeOnTheScreen();

    await userEvent.press(
      screen.getByRole('button', { name: 'Cambiar número' }),
    );

    expect(await screen.findByDisplayValue('300 482 1937')).toBeOnTheScreen();
  });

  it('«Verificar» se activa con los 6 dígitos', async () => {
    await open();
    expect(verify()).toBeDisabled();

    await userEvent.type(field(), '48291');
    expect(verify()).toBeDisabled();

    await userEvent.type(field(), '3');
    expect(verify()).toBeEnabled();
  });

  it('mientras verifica lo dice y no deja repetir', async () => {
    const { calls } = await open({ [VERIFY]: 'pending' });
    await userEvent.type(field(), '482913');

    await userEvent.press(verify());

    const busy = screen.getByRole('button', { name: 'Verificando…' });
    expect(busy).toBeDisabled();
    await userEvent.press(busy);
    expect(calls).toEqual([SEND, VERIFY]);
  });

  it.each([
    ['INVALID_OTP', 'El código es incorrecto. Revíselo o pida uno nuevo.'],
    ['OTP_EXPIRED', 'El código venció. Pida uno nuevo.'],
    ['TOO_MANY_ATTEMPTS', 'Demasiados intentos. Pida un código nuevo.'],
  ])('%s: lo explica bajo el campo y lo borra', async (code, message) => {
    await open({ [VERIFY]: [400, { code }] });
    await userEvent.type(field(), '482913');

    await userEvent.press(verify());

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(field()).toHaveDisplayValue('');
    expect(verify()).toBeDisabled();

    await userEvent.type(field(), '1');
    expect(screen.queryByText(message)).not.toBeOnTheScreen();
  });

  it('sin conexión lo avisa y conserva lo escrito', async () => {
    await open({ [VERIFY]: 'offline' });
    await userEvent.type(field(), '482913');

    await userEvent.press(verify());

    expect(
      await screen.findByText(
        'Sin conexión. Revise su internet e inténtelo de nuevo.',
      ),
    ).toBeOnTheScreen();
    expect(field()).toHaveDisplayValue('482913');
    expect(verify()).toBeEnabled();
  });

  it('si la sesión no se puede validar, no entra y lo dice', async () => {
    await open({ [VERIFY]: TOKEN, 'GET /api/me': [500, {}] });
    await userEvent.type(field(), '482913');

    await userEvent.press(verify());

    expect(
      await screen.findByText(
        'No se pudo validar la sesión. Inténtelo de nuevo.',
      ),
    ).toBeOnTheScreen();
    expect(authStore.getState().token).toBeNull();
    expect(field()).toHaveDisplayValue('482913');
  });

  it('deja pedir otro código después de la espera', async () => {
    const start = Date.now();
    const clock = jest.spyOn(Date, 'now').mockReturnValue(start);
    const { calls } = await open();
    const waiting = (left: string) =>
      screen.findByRole('button', { name: `Reenviar código en ${left}` });
    expect(await waiting('1:00')).toBeDisabled();

    clock.mockReturnValue(start + 18_000);
    expect(await waiting('0:42')).toBeDisabled();

    clock.mockReturnValue(start + 51_000);
    expect(await waiting('0:09')).toBeDisabled();

    await skipResendWait();
    await userEvent.press(
      screen.getByRole('button', { name: 'Reenviar código' }),
    );

    expect(calls).toEqual([SEND, SEND]);
    expect(await waiting('1:00')).toBeDisabled();
  });

  it('si no se pudo reenviar, lo avisa', async () => {
    await open();
    await skipResendWait();
    fakeApi({ [SEND]: [429, { code: 'TOO_MANY_OTP_REQUESTS' }] });

    await userEvent.press(
      screen.getByRole('button', { name: 'Reenviar código' }),
    );

    expect(
      await screen.findByText(
        'Demasiados intentos. Espere unos minutos antes de pedir otro código.',
      ),
    ).toBeOnTheScreen();
  });
});
