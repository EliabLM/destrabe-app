import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { QuoteCard } from '../../src/components/QuoteCard';

const quote = {
  amount: 85500,
  estimatedMinutes: 25,
  truckType: 'Grúa de plataforma',
  licensePlate: 'TKM482',
  note: 'Llego por la avenida.',
};
const accept = () => screen.getByRole('button', { name: 'Aceptar' });

describe('QuoteCard', () => {
  it('muestra solo el importe que recibe, con vehículo, placa y nota', async () => {
    await render(<QuoteCard {...quote} />);

    expect(screen.getAllByText(/\$/)).toHaveLength(1);
    expect(screen.getByText('$85.500')).toBeOnTheScreen();
    expect(screen.getByText('~25 min')).toBeOnTheScreen();
    expect(
      screen.getByText('Grúa de plataforma · Placa TKM482'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Llego por la avenida.')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  it('muestra la aclaración del importe si se la pasan', async () => {
    await render(<QuoteCard amount={85500} amountNote="Usted recibe" />);

    expect(screen.getByText('Usted recibe')).toBeOnTheScreen();
    expect(screen.queryByText(/min$/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/Placa/)).not.toBeOnTheScreen();
  });

  it('muestra la reserva y lo que le paga al operador si se los pasan', async () => {
    await render(
      <QuoteCard {...quote} amount={95000} reserve={9500} direct={85500} />,
    );

    expect(screen.getByText('Reserva')).toBeOnTheScreen();
    expect(screen.getByText('$9.500')).toBeOnTheScreen();
    expect(screen.getByText('Le paga al operador')).toBeOnTheScreen();
    expect(screen.getByText('$85.500')).toBeOnTheScreen();
  });

  it('«Aceptar» avisa', async () => {
    const onAccept = jest.fn();
    await render(<QuoteCard {...quote} onAccept={onAccept} />);

    await userEvent.press(accept());

    expect(onAccept).toHaveBeenCalledTimes(1);
  });

  it('mientras acepta no responde', async () => {
    const onAccept = jest.fn();
    await render(<QuoteCard {...quote} onAccept={onAccept} accepting />);
    const button = screen.getByRole('button', { name: 'Aceptando…' });

    await userEvent.press(button);

    expect(button).toBeBusy();
    expect(onAccept).not.toHaveBeenCalled();
  });

  it('con otra aceptación en curso queda deshabilitada', async () => {
    await render(<QuoteCard {...quote} onAccept={() => {}} disabled />);

    expect(accept()).toBeDisabled();
  });
});
