import React from 'react';
import { Linking } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { AuthStack } from '../../src/navigation/AuthStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi } from '../helpers/fakeApi';

const SEND = 'POST /api/auth/phone-number/send-otp';
const PHONE_ERROR =
  'Ingrese un número celular colombiano de 10 dígitos, por ejemplo 300 482 1937.';
const TERMS_ERROR =
  'Debe aceptar los términos de uso y el aviso de privacidad para continuar.';

const field = () => screen.getByLabelText('Número de celular');
const terms = () =>
  screen.getByRole('checkbox', {
    name: 'Acepto los términos de uso y el aviso de privacidad.',
  });
const send = () => screen.getByRole('button', { name: 'Enviar código' });

async function open() {
  await render(
    <NavigationContainer>
      <AuthStack />
    </NavigationContainer>,
  );
}

async function fill() {
  await userEvent.type(field(), '3004821937');
  await userEvent.press(terms());
}

describe('Ingreso · celular', () => {
  beforeEach(() => {
    authStore.setState({ token: null, user: null, hydrated: true });
  });

  it('empieza con el +57 puesto, la casilla sin marcar y sin poder enviar', async () => {
    await open();

    expect(screen.getByTestId('marca-destrabe')).toBeOnTheScreen();
    expect(screen.getByText('Destrabe')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Pida una grúa y reciba cotizaciones de operadores cercanos.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('+57')).toBeOnTheScreen();
    expect(
      screen.getByText('Le enviaremos un código por SMS para entrar.'),
    ).toBeOnTheScreen();
    expect(terms()).not.toBeChecked();
    expect(send()).toBeDisabled();
  });

  it('«Enviar código» exige el número completo y la casilla', async () => {
    await open();

    await userEvent.type(field(), '3004821937');
    expect(screen.getByDisplayValue('300 482 1937')).toBeOnTheScreen();
    expect(send()).toBeDisabled();

    await userEvent.press(terms());
    expect(send()).toBeEnabled();

    await userEvent.press(terms());
    expect(send()).toBeDisabled();
  });

  it('un número pegado con +57 no repite el prefijo', async () => {
    await open();

    await userEvent.paste(field(), '+57 300 482 1937');

    expect(screen.getByDisplayValue('300 482 1937')).toBeOnTheScreen();
  });

  it('abre los textos legales sin marcar la casilla', async () => {
    const openURL = jest
      .spyOn(Linking, 'openURL')
      .mockResolvedValue(undefined as never);
    await open();

    await userEvent.press(screen.getByText('términos de uso'));
    await userEvent.press(screen.getByText('aviso de privacidad'));

    expect(openURL.mock.calls.map(([url]) => url)).toEqual([
      expect.stringMatching(/\/legal\/terminos$/),
      expect.stringMatching(/\/legal\/privacidad$/),
    ]);
    expect(terms()).not.toBeChecked();
  });

  it('al salir con el número incompleto lo dice, y se quita al completarlo', async () => {
    await open();
    expect(screen.queryByText(PHONE_ERROR)).not.toBeOnTheScreen();

    await userEvent.type(field(), '30048219');
    expect(screen.getByText(PHONE_ERROR)).toBeOnTheScreen();
    expect(screen.queryByText(TERMS_ERROR)).not.toBeOnTheScreen();

    await userEvent.type(field(), '37');
    expect(screen.queryByText(PHONE_ERROR)).not.toBeOnTheScreen();
  });

  it('al enviar desde el teclado sin datos dice lo que falta, y se quita al marcar', async () => {
    const { calls } = fakeApi({});
    await open();

    await fireEvent(field(), 'submitEditing');
    expect(screen.getByText(PHONE_ERROR)).toBeOnTheScreen();
    expect(screen.getByText(TERMS_ERROR)).toBeOnTheScreen();

    await userEvent.press(terms());
    expect(screen.queryByText(TERMS_ERROR)).not.toBeOnTheScreen();
    expect(calls).toEqual([]);
  });

  it('mientras envía lo dice y no deja repetir', async () => {
    const { calls } = fakeApi({ [SEND]: 'pending' });
    await open();
    await fill();

    await userEvent.press(send());

    const sending = screen.getByRole('button', { name: 'Enviando código…' });
    expect(sending).toBeDisabled();
    await userEvent.press(sending);
    await fireEvent(field(), 'submitEditing');
    expect(calls).toEqual([SEND]);
    expect(terms()).toBeDisabled();
  });

  it('si no se pudo enviar lo explica y deja reintentar', async () => {
    fakeApi({ [SEND]: [500, {}] });
    await open();
    await fill();

    await userEvent.press(send());

    expect(
      await screen.findByText(
        'No pudimos enviar el código ahora. Inténtelo en unos minutos.',
      ),
    ).toBeOnTheScreen();
    expect(send()).toBeEnabled();
  });

  it('sin conexión lo dice', async () => {
    fakeApi({ [SEND]: 'offline' });
    await open();
    await fill();

    await userEvent.press(send());

    expect(
      await screen.findByText(
        'Sin conexión. Revise su internet e inténtelo de nuevo.',
      ),
    ).toBeOnTheScreen();
  });

  it('envía el número con +57 y pasa a la pantalla del código', async () => {
    const { bodies } = fakeApi({ [SEND]: [200, {}] });
    await open();
    await fill();

    await userEvent.press(send());

    expect(await screen.findByText('Código de verificación')).toBeOnTheScreen();
    expect(bodies).toEqual([{ phoneNumber: '+573004821937' }]);
  });
});
