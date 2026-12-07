import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Card } from '../../src/components/ui/card';
import { Text } from '../../src/components/ui/text';

describe('Card', () => {
  it('muestra su contenido y no es un botón', async () => {
    await render(
      <Card>
        <Text>Grúa de plataforma</Text>
      </Card>,
    );

    expect(screen.getByText('Grúa de plataforma')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  it('con onPress responde al toque', async () => {
    const onPress = jest.fn();
    await render(
      <Card onPress={onPress}>
        <Text>Avería</Text>
      </Card>,
    );

    await userEvent.press(screen.getByRole('button', { name: 'Avería' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
