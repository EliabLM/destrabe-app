import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Inbox } from 'lucide-react-native';
import { EmptyState } from '../../src/components/ui/empty-state';

describe('EmptyState', () => {
  it('dice qué pasa y qué hacer', async () => {
    const onAction = jest.fn();
    await render(
      <EmptyState
        icon={Inbox}
        title="Aún no tiene servicios"
        description="Aquí verá sus servicios."
        actionLabel="Nuevo servicio"
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Aún no tiene servicios')).toBeOnTheScreen();
    expect(screen.getByText('Aquí verá sus servicios.')).toBeOnTheScreen();

    await userEvent.press(
      screen.getByRole('button', { name: 'Nuevo servicio' }),
    );

    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('sin acción no muestra botón', async () => {
    await render(
      <EmptyState icon={Inbox} tone="danger" title="No se pudo cargar" />,
    );

    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });
});
