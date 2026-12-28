import React from 'react';
import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import { OnboardingStack } from '../../src/navigation/OnboardingStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

const PLATE_ERROR = 'Revise la placa: formato AAA123 o AAA12B, sin guiones.';

const api = (post?: Reply) =>
  fakeApi({
    'GET /api/me': [200, { user: {}, operatorProfile: null }],
    ...(post && { 'POST /api/operator/profile': post }),
  });

async function open() {
  await render(
    <NavigationContainer>
      <OnboardingStack />
    </NavigationContainer>,
  );
  await userEvent.press(await screen.findByText('Continuar'));
}

const submit = () => screen.getByRole('button', { name: 'Crear perfil' });
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const check = (name: string) =>
  userEvent.press(screen.getByRole('checkbox', { name }));
async function fill(plate = 'tkm482') {
  await type('Tipo de grúa *', 'Grúa de plataforma');
  await type('Placa *', plate);
  await check('Automóvil');
}

describe('Perfil de operador', () => {
  beforeEach(() => {
    authStore.setState({
      token: 'token-1',
      user: { id: 'u1', phone: '+573001112233', role: UserRole.OPERATOR },
      hydrated: true,
      profileReady: false,
      sessionError: null,
    });
  });

  it('pide tipo y placa antes de dejar crear, sin repetir el título', async () => {
    api();
    await open();

    expect(screen.queryByText(/perfil de operador/i)).not.toBeOnTheScreen();
    expect(screen.getByText('Formato AAA123 o AAA12B.')).toBeVisible();
    expect(submit()).toBeDisabled();
    expect(
      screen.getByText('Complete el tipo de grúa y la placa.'),
    ).toBeVisible();

    await fill();
    expect(submit()).toBeEnabled();
  });

  it('una placa o un enlace mal escritos se avisan y no se envían', async () => {
    const { calls } = api();
    await open();
    await fill('TK-482');
    await type('Foto del vehículo (enlace, opcional)', 'http://foto');

    await userEvent.press(submit());

    expect(screen.getByText(PLATE_ERROR)).toBeVisible();
    expect(screen.getByText('Debe empezar por https://')).toBeVisible();
    expect(calls).toEqual(['GET /api/me']);
  });

  it('al guardar muestra "Creando perfil…" y no se puede repetir', async () => {
    api('pending');
    await open();
    await fill();

    await userEvent.press(submit());

    expect(
      screen.getByRole('button', { name: 'Creando perfil…' }),
    ).toBeDisabled();
    expect(screen.getByLabelText('Placa *')).toHaveProp('editable', false);
  });

  it('si falla, avisa y conserva lo escrito', async () => {
    api('offline');
    await open();
    await fill();

    await userEvent.press(submit());

    expect(await screen.findByText(/Revise su internet/)).toBeVisible();
    expect(screen.getByLabelText('Placa *')).toHaveProp('value', 'tkm482');
    expect(submit()).toBeEnabled();
  });

  it('crea el perfil, con la disponibilidad elegida, y entra', async () => {
    const { bodies } = api([201, {}]);
    await open();
    await fill();
    await userEvent.press(
      screen.getByRole('switch', { name: 'Quedar disponible al terminar' }),
    );

    await userEvent.press(submit());

    expect(bodies.at(-1)).toEqual({
      truckType: 'Grúa de plataforma',
      licensePlate: 'tkm482',
      vehicleTypes: ['CAR'],
      available: true,
    });
    expect(authStore.getState().profileReady).toBe(true);
  });

  it('si el servidor dice que ya tiene perfil, entra', async () => {
    api([409, { code: 'PROFILE_ALREADY_EXISTS' }]);
    await open();
    await fill();

    await userEvent.press(submit());

    expect(authStore.getState().profileReady).toBe(true);
  });

  it('pide los vehículos que carga y no crea el perfil sin ninguno', async () => {
    const { calls } = api([201, {}]);
    await open();

    expect(screen.getByText('Vehículos que carga *')).toBeVisible();
    expect(
      screen.getByText(
        'Solo recibirá solicitudes de los tipos que marque. Puede cambiarlos en Cuenta.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Incluye motocarro y cuatrimoto')).toBeVisible();
    await type('Tipo de grúa *', 'Grúa de plataforma');
    await type('Placa *', 'tkm482');

    await userEvent.press(submit());

    expect(
      screen.getByText('Marque al menos un tipo de vehículo.'),
    ).toBeVisible();
    expect(calls).toEqual(['GET /api/me']);

    await check('Camioneta o SUV');
    expect(
      screen.queryByText('Marque al menos un tipo de vehículo.'),
    ).not.toBeOnTheScreen();
  });

  it('envía los tipos marcados en el orden de la lista', async () => {
    const { bodies } = api([201, {}]);
    await open();
    await fill();
    await check('Camión o bus');
    await check('Moto');
    await check('Camión o bus');

    await userEvent.press(submit());

    expect(bodies.at(-1)).toMatchObject({
      vehicleTypes: ['MOTORCYCLE', 'CAR'],
    });
  });
});
