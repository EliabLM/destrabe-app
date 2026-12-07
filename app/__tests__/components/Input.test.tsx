import React, { useState } from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Input } from '../../src/components/ui/input';

function Controlled(
  props: Omit<React.ComponentProps<typeof Input>, 'value' | 'onChangeText'>,
) {
  const [value, setValue] = useState('');
  return <Input {...props} value={value} onChangeText={setValue} />;
}

describe('Input', () => {
  it('se encuentra por su etiqueta y recibe lo escrito', async () => {
    await render(<Controlled label="Celular" prefix="+57" />);

    await userEvent.type(screen.getByLabelText('Celular'), '300');

    expect(screen.getByText('Celular')).toBeOnTheScreen();
    expect(screen.getByText('+57')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('300')).toBeOnTheScreen();
  });

  it('muestra la ayuda y, si hay error, el error en su lugar', async () => {
    const view = await render(
      <Input label="Placa" help="Formato AAA123." value="" />,
    );
    expect(screen.getByText('Formato AAA123.')).toBeOnTheScreen();

    await view.rerender(
      <Input
        label="Placa"
        help="Formato AAA123."
        error="La placa no es válida."
        value="TK-482"
      />,
    );

    expect(screen.getByText('La placa no es válida.')).toBeOnTheScreen();
    expect(screen.queryByText('Formato AAA123.')).not.toBeOnTheScreen();
  });

  it('el contador cuenta lo escrito sin cortar el texto', async () => {
    await render(<Controlled label="Descripción" multiline counter={5} />);

    await userEvent.type(screen.getByLabelText('Descripción'), 'No prende');

    expect(screen.getByText('9/5')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('No prende')).toBeOnTheScreen();
  });

  it('deshabilitado no se puede editar', async () => {
    const onChangeText = jest.fn();
    await render(
      <Input
        label="Placa"
        value="TKM482"
        disabled
        onChangeText={onChangeText}
      />,
    );

    await userEvent.type(screen.getByLabelText('Placa'), 'X');

    expect(onChangeText).not.toHaveBeenCalled();
  });
});
