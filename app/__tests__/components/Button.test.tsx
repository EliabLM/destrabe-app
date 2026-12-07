import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Button } from '../../src/components/ui/button';
import { Text } from '../../src/components/ui/text';

const VARIANTS = [
  'default',
  'asfalto',
  'secondary',
  'outline',
  'ghost',
  'destructive',
  'destructive-outline',
] as const;

describe('Button', () => {
  it.each(VARIANTS)('la variante %s responde al toque', async (variant) => {
    const onPress = jest.fn();
    await render(
      <Button variant={variant} onPress={onPress}>
        <Text>Solicitar</Text>
      </Button>,
    );

    await userEvent.press(screen.getByRole('button', { name: 'Solicitar' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('deshabilitado no responde', async () => {
    const onPress = jest.fn();
    await render(
      <Button disabled onPress={onPress}>
        <Text>Solicitar</Text>
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Solicitar' });
    await userEvent.press(button);

    expect(button).toBeDisabled();
    expect(onPress).not.toHaveBeenCalled();
  });

  it('cargando muestra el indicador y no responde', async () => {
    const onPress = jest.fn();
    await render(
      <Button loading onPress={onPress}>
        <Text>Solicitando…</Text>
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Solicitando…' });
    await userEvent.press(button);

    expect(screen.getByTestId('button-spinner')).toBeOnTheScreen();
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    expect(onPress).not.toHaveBeenCalled();
  });
});
