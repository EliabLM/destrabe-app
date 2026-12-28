import React from 'react';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import * as Location from 'expo-location';
import { UserRole } from '@destrabe/shared';
import { OperatorTabs } from '../../src/navigation/OperatorTabs';
import { authStore } from '../../src/stores/authStore';
import { operatorStore } from '../../src/stores/operatorStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const me = (vehicleTypes: string[]): Reply => [
  200,
  {
    user: {},
    operatorProfile: {
      available: false,
      truckType: 'Grúa de plataforma',
      licensePlate: 'TKM482',
      vehicleTypes,
    },
  },
];
const PATCH = 'PATCH /api/operator/profile';
const NONE = 'Marque al menos un tipo de vehículo.';

const box = (name: string) => screen.getByRole('checkbox', { name });
const button = (name: string) => screen.getByRole('button', { name });

async function openEditor(row = 'Automóvil, Camioneta o SUV') {
  await render(
    <NavigationContainer>
      <OperatorTabs />
    </NavigationContainer>,
  );
  await userEvent.press(screen.getByRole('tab', { name: 'Cuenta' }));
  await screen.findByText(row);
  await userEvent.press(button('Vehículos que carga'));
  await screen.findByText(
    'Solo recibe solicitudes de los tipos marcados. Las solicitudes viejas, sin tipo, le llegan igual.',
  );
}

describe('Vehículos que carga en Cuenta', () => {
  beforeEach(() => {
    jest
      .mocked(Location.requestForegroundPermissionsAsync)
      .mockResolvedValue({ granted: false } as never);
    authStore.setState({
      token: 'token-1',
      user: { id: 'u1', phone: '+573152076648', role: UserRole.OPERATOR },
      hydrated: true,
      profileReady: true,
    });
  });

  it('Cuenta muestra los tipos marcados y abre la lista para cambiarlos', async () => {
    fakeApi({ 'GET /api/me': me(['CAR', 'PICKUP_SUV']) });
    await openEditor();

    expect(box('Automóvil')).toBeChecked();
    expect(box('Camioneta o SUV')).toBeChecked();
    expect(box('Moto')).not.toBeChecked();
    expect(
      screen.getByText(
        'Cambiar la lista no afecta las cotizaciones que ya envió ni sus servicios asignados.',
      ),
    ).toBeVisible();
  });

  it('sin ninguno marcado avisa y no deja guardar', async () => {
    const { calls } = fakeApi({ 'GET /api/me': me(['CAR']) });
    await openEditor('Automóvil');

    await userEvent.press(box('Automóvil'));

    expect(screen.getByText(NONE)).toBeVisible();
    expect(button('Guardar')).toBeDisabled();
    expect(calls).not.toContain(PATCH);
  });

  it('guarda, vuelve a Cuenta y lo confirma', async () => {
    const { bodies, calls } = fakeApi({
      'GET /api/me': me(['CAR', 'PICKUP_SUV']),
      [PATCH]: [200, { vehicleTypes: ['CAR', 'PICKUP_SUV', 'VAN'] }],
    });
    await openEditor();

    await userEvent.press(box('Van o microbús'));
    await userEvent.press(button('Guardar'));

    expect(bodies[calls.indexOf(PATCH)]).toEqual({
      vehicleTypes: ['CAR', 'PICKUP_SUV', 'VAN'],
    });
    expect(
      await screen.findByText(
        'Listo. Recibirá solicitudes de 3 tipos de vehículo.',
      ),
    ).toBeVisible();
    expect(
      screen.getByText('Automóvil, Camioneta o SUV, Van o microbús'),
    ).toBeVisible();
  });

  it('si no se guarda, avisa y conserva lo marcado', async () => {
    fakeApi({ 'GET /api/me': me(['CAR']), [PATCH]: 'offline' });
    await openEditor('Automóvil');

    await userEvent.press(box('Moto'));
    await userEvent.press(button('Guardar'));

    expect(await screen.findByText(/Revise su internet/)).toBeVisible();
    expect(box('Moto')).toBeChecked();
    expect(box('Automóvil')).toBeChecked();
  });

  it('el editor toma la lista del servidor, no la que quedó guardada', async () => {
    operatorStore.setState({ vehicleTypes: ['MOTORCYCLE'] as never });
    let answer!: () => void;
    const slow = new Promise<[number, unknown]>((resolve) => {
      answer = () => resolve(me(['CAR']) as [number, unknown]);
    });
    fakeApi({ 'GET /api/me': slow });
    await render(
      <NavigationContainer>
        <OperatorTabs />
      </NavigationContainer>,
    );
    await userEvent.press(screen.getByRole('tab', { name: 'Cuenta' }));
    await userEvent.press(
      await screen.findByRole('button', { name: 'Vehículos que carga' }),
    );

    expect(
      screen.queryByRole('checkbox', { name: 'Moto' }),
    ).not.toBeOnTheScreen();
    await act(async () => answer());

    expect(
      await screen.findByRole('checkbox', { name: 'Automóvil' }),
    ).toBeChecked();
    expect(box('Moto')).not.toBeChecked();
  });
});
