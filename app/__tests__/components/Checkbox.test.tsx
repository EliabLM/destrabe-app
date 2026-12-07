import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Checkbox } from '../../src/components/ui/checkbox';

describe('Checkbox', () => {
  it('muestra si está marcada y avisa el cambio al tocar el texto', async () => {
    const onCheckedChange = jest.fn();
    await render(
      <Checkbox
        label="Acepto los términos"
        checked={false}
        onCheckedChange={onCheckedChange}
      />,
    );
    const box = screen.getByRole('checkbox', { name: 'Acepto los términos' });
    expect(box).not.toBeChecked();

    await userEvent.press(screen.getByText('Acepto los términos'));

    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('marcada, al tocarla se desmarca', async () => {
    const onCheckedChange = jest.fn();
    await render(
      <Checkbox label="Acepto" checked onCheckedChange={onCheckedChange} />,
    );
    const box = screen.getByRole('checkbox', { name: 'Acepto' });
    expect(box).toBeChecked();

    await userEvent.press(box);

    expect(onCheckedChange).toHaveBeenCalledWith(false);
  });

  it('deshabilitada no cambia', async () => {
    const onCheckedChange = jest.fn();
    await render(
      <Checkbox
        label="Acepto"
        checked={false}
        disabled
        onCheckedChange={onCheckedChange}
      />,
    );

    await userEvent.press(screen.getByRole('checkbox', { name: 'Acepto' }));

    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
