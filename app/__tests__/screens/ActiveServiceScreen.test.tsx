import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { OperatorTabs } from '../../src/navigation/OperatorTabs';
import { featuresStore } from '../../src/stores/featuresStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: async () => ({ granted: false }),
}));

const LIST = 'GET /api/operator/services';
const DETAIL = 'GET /services/s1';
const COMPLETE = 'PATCH /services/s1/status';

const active = (status: string): Reply => [
  200,
  {
    items: [
      {
        id: 's1',
        type: 'TRANSFER',
        status: 'ACTIVE',
        originLat: 10.4236,
        originLng: -75.5478,
        originAddress: null,
        destLat: 10.39,
        destLng: -75.48,
        destAddress: 'Taller El Bosque',
        description: 'No prende',
        createdAt: '2026-12-07T10:00:00.000Z',
        client: { name: 'Ana Ruiz', phoneNumber: '+573001112233' },
        payment: { status, amount: 95000 },
      },
    ],
    nextCursor: null,
  },
];
const detail = (status: string): Reply => [
  200,
  {
    id: 's1',
    payment: {
      id: 'p1',
      status,
      amount: 95000,
      commission: 9500,
      operatorAmount: 85500,
    },
  },
];

const api = (status = 'CONFIRMED', routes: Record<string, Reply> = {}) =>
  fakeApi({
    'GET /api/me': [200, { operatorProfile: { available: true } }],
    [LIST]: active(status),
    [DETAIL]: detail(status),
    ...routes,
  });

async function open() {
  await render(
    <NavigationContainer>
      <OperatorTabs />
    </NavigationContainer>,
  );
  await userEvent.press(screen.getByRole('tab', { name: 'Activo' }));
}

const complete = () =>
  screen.getByRole('button', { name: 'Marcar completado' });
const HINT = 'Podrá completarlo cuando el pago esté confirmado.';

describe('Servicio activo', () => {
  beforeEach(() => {
    featuresStore.setState({ features: ['serviciosOperador'] });
  });

  it('muestra cliente, lugar, pago y lo que recibe', async () => {
    api();
    await open();

    expect(await screen.findByText('Ana Ruiz')).toBeVisible();
    expect(screen.getByText('+573001112233')).toBeVisible();
    expect(screen.getByText('Traslado')).toBeVisible();
    expect(screen.getByText('10.4236, -75.5478')).toBeVisible();
    expect(screen.getByText('Taller El Bosque')).toBeVisible();
    expect(screen.getByText('Pago confirmado')).toBeVisible();
    expect(screen.getByText('Usted recibe')).toBeVisible();
    expect(screen.getByText('$85.500')).toBeVisible();
    expect(
      screen.getByText('Total para el cliente $95.000 · Comisión $9.500'),
    ).toBeVisible();
    expect(screen.getAllByText('Servicio activo')).toHaveLength(1);
    expect(complete()).toBeEnabled();
    expect(screen.queryByText(HINT)).not.toBeOnTheScreen();
  });

  it('no falla si el servidor no manda el cliente ni las direcciones', async () => {
    const [, body] = active('CONFIRMED') as [number, { items: object[] }];
    const masked = {
      ...body.items[0],
      originAddress: null,
      destAddress: null,
      client: { name: null, phoneNumber: null },
    };
    api('CONFIRMED', {
      [LIST]: [200, { items: [masked], nextCursor: null }],
    });
    await open();

    expect(await screen.findByText('Traslado')).toBeVisible();
    expect(screen.queryByText('Ana Ruiz')).not.toBeOnTheScreen();
    expect(screen.queryByText('Taller El Bosque')).not.toBeOnTheScreen();
    expect(screen.getByText('Cliente')).toBeVisible();
    expect(screen.getByText('Pago confirmado')).toBeVisible();
  });

  it('con el pago pendiente no deja completar', async () => {
    api('PENDING');
    await open();

    expect(await screen.findByText('Pago pendiente')).toBeVisible();
    expect(complete()).toBeDisabled();
    expect(screen.getByText(HINT)).toBeVisible();
  });

  it('mientras consulta muestra la carga', async () => {
    api('CONFIRMED', { [LIST]: 'pending' });
    await open();

    expect(await screen.findByLabelText('Cargando')).toBeOnTheScreen();
  });

  it('sin servicio activo lo dice y lleva a Cercanos', async () => {
    api('CONFIRMED', { [LIST]: [200, { items: [], nextCursor: null }] });
    await open();
    expect(
      await screen.findByText('No tiene un servicio activo'),
    ).toBeVisible();

    await userEvent.press(
      screen.getByRole('button', { name: 'Ver servicios cercanos' }),
    );

    expect(screen.getByRole('tab', { name: 'Cercanos' })).toBeSelected();
  });

  it('si no carga, permite reintentar', async () => {
    api('CONFIRMED', { [DETAIL]: 'offline' });
    await open();
    expect(
      await screen.findByText(
        'Sin conexión. Revise su internet e inténtelo de nuevo.',
      ),
    ).toBeVisible();

    api();
    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Ana Ruiz')).toBeVisible();
  });

  it('sin la lista de servicios habilitada lo dice', async () => {
    featuresStore.setState({ features: [] });
    api();
    await open();

    expect(
      await screen.findByText(
        'La lista de servicios no está disponible todavía.',
      ),
    ).toBeVisible();
  });

  it('al completar lo confirma y vuelve a consultar', async () => {
    api('CONFIRMED', { [COMPLETE]: [200, {}] });
    await open();
    await screen.findByText('Ana Ruiz');

    await userEvent.press(complete());

    expect(await screen.findByText('Servicio completado')).toBeVisible();
    api('CONFIRMED', { [LIST]: [200, { items: [], nextCursor: null }] });
    await userEvent.press(screen.getByRole('button', { name: 'Listo' }));
    expect(
      await screen.findByText('No tiene un servicio activo'),
    ).toBeVisible();
  });

  it('si no se pudo completar, avisa y conserva el servicio', async () => {
    api('CONFIRMED', { [COMPLETE]: [409, { code: 'PAYMENT_PENDING' }] });
    await open();
    await screen.findByText('Ana Ruiz');

    await userEvent.press(complete());

    expect(await screen.findByText(/El pago debe confirmarse/)).toBeVisible();
    expect(complete()).toBeEnabled();
  });
});
