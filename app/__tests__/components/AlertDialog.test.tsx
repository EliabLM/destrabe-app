import React from 'react';
import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { AlertDialog } from '../../src/components/ui/alert-dialog';

const button = (name: string) => screen.getByRole('button', { name });

function setup(props: Partial<React.ComponentProps<typeof AlertDialog>> = {}) {
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  const element = (
    <AlertDialog
      visible
      title="¿Eliminar su cuenta?"
      description="No se puede deshacer."
      confirmLabel="Eliminar mi cuenta"
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    />
  );
  return { element, onConfirm, onCancel };
}

const back = () =>
  fireEvent(screen.getByTestId('alert-dialog'), 'requestClose');

describe('AlertDialog', () => {
  it('confirma', async () => {
    const { element, onConfirm, onCancel } = setup();
    await render(element);
    expect(screen.getByText('¿Eliminar su cuenta?')).toBeOnTheScreen();
    expect(screen.getByText('No se puede deshacer.')).toBeOnTheScreen();

    await userEvent.press(button('Eliminar mi cuenta'));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('cancela con el botón y con atrás', async () => {
    const { element, onConfirm, onCancel } = setup();
    await render(element);

    await userEvent.press(button('Cancelar'));
    await back();

    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('atrás solo cierra cuando el segundo botón lleva a otra parte', async () => {
    const onDismiss = jest.fn();
    const { element, onConfirm, onCancel } = setup({ onDismiss });
    await render(element);

    await back();

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('sin onCancel es un aviso de un botón, y atrás lo acepta', async () => {
    const { element, onConfirm } = setup({
      onCancel: undefined,
      confirmLabel: 'Entendido',
    });
    await render(element);
    expect(screen.getAllByRole('button')).toHaveLength(1);

    await back();

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('mientras confirma no se puede repetir ni cancelar', async () => {
    const { element, onConfirm, onCancel } = setup({ loading: true });
    await render(element);

    await userEvent.press(button('Eliminar mi cuenta'));
    await userEvent.press(button('Cancelar'));
    await back();

    expect(button('Eliminar mi cuenta')).toBeBusy();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('oculto no muestra nada', async () => {
    await render(setup({ visible: false }).element);

    expect(screen.queryByText('¿Eliminar su cuenta?')).not.toBeOnTheScreen();
  });
});
