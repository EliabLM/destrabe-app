import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { OperatorPhoto } from '../../src/components/photos/OperatorPhoto';
import { authStore } from '../../src/stores/authStore';

beforeEach(() => authStore.setState({ token: 'token-1' }));

describe('OperatorPhoto', () => {
  it('pide la foto con su versión', async () => {
    await render(<OperatorPhoto operatorId="op-1" version="v1" />);

    expect(screen.getByTestId('operator-photo').props.source.uri).toBe(
      'http://localhost:3000/api/operators/op-1/photo?v=v1',
    );
  });

  it('tras un fallo, una versión nueva vuelve a intentar', async () => {
    const view = await render(<OperatorPhoto operatorId="op-1" version="v1" />);
    await act(async () => {
      screen.getByTestId('operator-photo').props.onError();
    });
    expect(screen.getByLabelText('Grúa sin foto')).toBeOnTheScreen();

    await view.rerender(<OperatorPhoto operatorId="op-1" version="v2" />);

    expect(screen.getByTestId('operator-photo').props.source.uri).toMatch(
      /v=v2$/,
    );
  });

  it('tras un fallo, otro operador vuelve a intentar', async () => {
    const view = await render(<OperatorPhoto operatorId="op-1" version="v1" />);
    await act(async () => {
      screen.getByTestId('operator-photo').props.onError();
    });

    await view.rerender(<OperatorPhoto operatorId="op-2" version="v1" />);

    expect(screen.getByTestId('operator-photo')).toBeOnTheScreen();
  });
});
