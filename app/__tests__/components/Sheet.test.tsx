import React from 'react';
import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { Sheet } from '../../src/components/ui/sheet';
import { Text } from '../../src/components/ui/text';

function sheet(
  onClose: () => void,
  props: Partial<React.ComponentProps<typeof Sheet>> = {},
) {
  return (
    <Sheet visible title="Cotizar servicio" onClose={onClose} {...props}>
      <Text>Importe</Text>
    </Sheet>
  );
}

const back = () => fireEvent(screen.getByTestId('sheet'), 'requestClose');
const outside = () =>
  userEvent.press(screen.getByRole('button', { name: 'Cerrar' }));

describe('Sheet', () => {
  it('muestra el título y el contenido', async () => {
    await render(sheet(() => {}));

    expect(screen.getByText('Cotizar servicio')).toBeOnTheScreen();
    expect(screen.getByText('Importe')).toBeOnTheScreen();
  });

  it('se cierra al tocar fuera y con atrás', async () => {
    const onClose = jest.fn();
    await render(sheet(onClose));

    await outside();
    await back();

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('bloqueada no se cierra', async () => {
    const onClose = jest.fn();
    await render(sheet(onClose, { dismissible: false }));

    await outside();
    await back();

    expect(onClose).not.toHaveBeenCalled();
  });

  it('oculta no muestra nada', async () => {
    await render(sheet(() => {}, { visible: false }));

    expect(screen.queryByText('Cotizar servicio')).not.toBeOnTheScreen();
  });
});
