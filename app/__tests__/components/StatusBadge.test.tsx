import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { StatusBadge } from '../../src/components/ui/status-badge';

describe('StatusBadge', () => {
  it.each([
    ['PENDING', 'Pendiente'],
    ['QUOTED', 'Cotizado'],
    ['ACTIVE', 'Activo'],
    ['COMPLETED', 'Completado'],
    ['CANCELLED', 'Cancelado'],
  ])('el servicio %s se lee «%s»', async (status, label) => {
    await render(<StatusBadge status={status} />);

    expect(screen.getByText(label)).toBeOnTheScreen();
  });

  it.each([
    ['PENDING', 'Pago pendiente'],
    ['CONFIRMED', 'Pago confirmado'],
    ['FAILED', 'Pago rechazado'],
    ['CANCELLED', 'Pago cancelado'],
    ['REFUNDED', 'Pago reembolsado'],
  ])('el pago %s se lee «%s»', async (status, label) => {
    await render(<StatusBadge kind="payment" status={status} />);

    expect(screen.getByText(label)).toBeOnTheScreen();
  });

  it('un estado que la app no conoce se muestra tal cual', async () => {
    await render(<StatusBadge status="EN_CAMINO" />);

    expect(screen.getByText('EN_CAMINO')).toBeOnTheScreen();
  });
});
