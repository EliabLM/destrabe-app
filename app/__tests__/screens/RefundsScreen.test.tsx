import React from 'react';
import { Linking } from 'react-native';
import { render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import { ClientStack } from '../../src/navigation/ClientStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';
import { refundCase } from '../helpers/paidService';

const LIST = 'GET /api/me/refund-cases';
const day = (month: number, date: number, hour = 10, minute = 0) =>
  new Date(2026, month - 1, date, hour, minute).toISOString();

const ITEMS = [
  refundCase({
    serviceId: 's1',
    serviceType: 'BREAKDOWN',
    serviceCreatedAt: day(12, 25, 15, 42),
    createdAt: day(12, 25, 15, 58),
  }),
  refundCase({
    id: 'case-2',
    serviceId: 's2',
    amount: 12000,
    reason: 'LATE',
    serviceType: 'BREAKDOWN',
    serviceCreatedAt: day(12, 22),
    createdAt: day(12, 22),
    dueDate: '2026-12-28',
  }),
  refundCase({
    id: 'case-3',
    serviceId: 's3',
    amount: 8000,
    reason: 'DUPLICATE',
    status: 'DONE',
    serviceType: 'TRANSFER',
    serviceCreatedAt: day(12, 12),
    createdAt: day(12, 12),
    dueDate: '2026-12-16',
    closedAt: day(12, 15),
  }),
];

const page = (items: object[], nextCursor: string | null = null): Reply => [
  200,
  { items, nextCursor },
];

const open = () =>
  render(
    <NavigationContainer
      initialState={{ routes: [{ name: 'Account' }, { name: 'Refunds' }] }}
    >
      <ClientStack />
    </NavigationContainer>,
  );

const press = (name: string) =>
  userEvent
    .setup({ advanceTimers: jest.advanceTimersByTime })
    .press(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 25, 16) });
  authStore.setState({
    token: 'token-1',
    user: { id: 'u1', phone: '+573001112233', role: UserRole.CLIENT },
    hydrated: true,
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  delete process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP;
});

describe('Mis devoluciones', () => {
  it('lista valor, estado, motivo, fechas y servicio', async () => {
    fakeApi({ [LIST]: page(ITEMS) });
    await open();

    expect(await screen.findByText('$9.500')).toBeOnTheScreen();
    for (const text of [
      'Le devolvemos cada una en máximo 3 días hábiles. Destrabe lo llama para acordar a dónde enviarla.',
      'El operador canceló',
      'Pedida hoy · a más tardar el 30 dic',
      'Avería · hoy 3:42 p. m.',
      '$12.000',
      'Pago que llegó después del plazo',
      'Pedida el 22 dic · a más tardar el 28 dic',
      'Avería · 22 dic',
      '$8.000',
      'Pago hecho dos veces',
      'Devuelta el 15 dic',
      'Traslado · 12 dic',
      'Devuelta',
    ]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getAllByText('Devolución pendiente')).toHaveLength(2);
  });

  it('mientras carga muestra el esqueleto', async () => {
    fakeApi({ [LIST]: 'pending' });
    await open();

    expect(
      screen.getAllByRole('progressbar', { name: 'Cargando' }).length,
    ).toBeGreaterThan(0);
  });

  it('sin devoluciones lo dice', async () => {
    fakeApi({ [LIST]: page([]) });
    await open();

    expect(await screen.findByText('No tiene devoluciones')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Si cancelamos un servicio con devolución o un pago llega tarde, lo verá aquí.',
      ),
    ).toBeOnTheScreen();
  });

  it('si falla lo dice y deja reintentar', async () => {
    fakeApi({ [LIST]: 'offline' });
    await open();
    expect(await screen.findByText('Sin conexión')).toBeOnTheScreen();
    fakeApi({ [LIST]: page(ITEMS) });

    await press('Reintentar');

    expect(await screen.findByText('$12.000')).toBeOnTheScreen();
  });

  it('trae más al pedirlas', async () => {
    fakeApi({ [LIST]: page(ITEMS.slice(0, 1), 'c1') });
    await open();
    await screen.findByText('$9.500');
    fakeApi({ [LIST]: page(ITEMS.slice(1)) });

    await press('Ver más');

    expect(await screen.findByText('$12.000')).toBeOnTheScreen();
    expect(screen.getByText('$9.500')).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: 'Ver más' }),
    ).not.toBeOnTheScreen();
  });
});

describe('Escribir a Destrabe', () => {
  const NAME = 'Escribir a Destrabe';

  it('sin número configurado no aparece', async () => {
    fakeApi({ [LIST]: page(ITEMS) });
    await open();
    await screen.findByText('$9.500');

    expect(screen.queryByRole('button', { name: NAME })).toBeNull();
  });

  it('con número abre WhatsApp', async () => {
    process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP = '573001112233';
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    fakeApi({ [LIST]: page(ITEMS) });
    await open();
    await screen.findByText('$9.500');

    await press(NAME);

    expect(openURL).toHaveBeenCalledWith('https://wa.me/573001112233');
  });

  it('si no se puede abrir, lo dice', async () => {
    process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP = '573001112233';
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('sin app'));
    fakeApi({ [LIST]: page(ITEMS) });
    await open();
    await screen.findByText('$9.500');

    await press(NAME);

    expect(
      await screen.findByText(
        'No pudimos abrir WhatsApp. Escriba al +573001112233.',
      ),
    ).toBeOnTheScreen();
  });
});
