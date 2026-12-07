import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { Toast } from '../../src/components/ui/toast';

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

  it('muestra el aviso y pide quitarse a los 4 segundos', async () => {
    const onDismiss = jest.fn();
    const view = await render(
      <Toast
        title="Cotización enviada."
        message="El cliente ya puede verla."
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByText(/Cotización enviada\./)).toBeOnTheScreen();

    await wait(3999);
    // Un nuevo render de la pantalla no reinicia la cuenta.
    await view.rerender(
      <Toast
        title="Cotización enviada."
        message="El cliente ya puede verla."
        onDismiss={() => onDismiss()}
      />,
    );
    expect(onDismiss).not.toHaveBeenCalled();
    await wait(1);

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('sin mensaje no muestra nada ni pide quitarse', async () => {
    const onDismiss = jest.fn();
    await render(<Toast message={null} onDismiss={onDismiss} />);

    await wait(10_000);

    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
