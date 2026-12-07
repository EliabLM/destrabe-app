import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Switch } from '../../src/components/ui/switch';

const get = () => screen.getByRole('switch', { name: 'Disponible' });

describe('Switch', () => {
  it('apagado, al tocarlo pide encender', async () => {
    const onCheckedChange = jest.fn();
    await render(
      <Switch
        accessibilityLabel="Disponible"
        checked={false}
        onCheckedChange={onCheckedChange}
      />,
    );
    expect(get()).not.toBeChecked();

    await userEvent.press(get());

    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it.each([{ disabled: true }, { loading: true }])(
    'con %o no cambia',
    async (state) => {
      const onCheckedChange = jest.fn();
      await render(
        <Switch
          accessibilityLabel="Disponible"
          checked
          onCheckedChange={onCheckedChange}
          {...state}
        />,
      );

      await userEvent.press(get());

      expect(get()).toBeChecked();
      expect(get()).toBeDisabled();
      expect(onCheckedChange).not.toHaveBeenCalled();
    },
  );

  it('mientras guarda muestra el indicador', async () => {
    await render(
      <Switch
        accessibilityLabel="Disponible"
        checked={false}
        loading
        onCheckedChange={() => {}}
      />,
    );

    expect(get()).toBeBusy();
    expect(screen.getByTestId('switch-spinner')).toBeOnTheScreen();
  });
});
