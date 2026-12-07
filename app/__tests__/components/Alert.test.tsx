import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Alert } from '../../src/components/ui/alert';

describe('Alert', () => {
  it('se anuncia como aviso con su título y su texto', async () => {
    await render(
      <Alert variant="warning" title="Pago de demostración.">
        No se cobra dinero.
      </Alert>,
    );

    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.getByText(/Pago de demostración\./)).toBeOnTheScreen();
    expect(screen.getByText(/No se cobra dinero\./)).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  it('ofrece una acción', async () => {
    const onAction = jest.fn();
    await render(
      <Alert variant="danger" actionLabel="Reintentar" onAction={onAction}>
        No pudimos cargar más servicios.
      </Alert>,
    );

    await userEvent.press(screen.getByRole('button', { name: 'Reintentar' }));

    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
