import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { ClientStack } from '../../src/navigation/ClientStack';
import { fakeApi } from '../helpers/fakeApi';

describe('Pago', () => {
  it('el cliente ve el total, sin la comisión ni lo del operador', async () => {
    fakeApi({
      'GET /services/s1': [
        200,
        {
          payment: {
            id: 'p1',
            status: 'PENDING',
            amount: 95000,
            commission: 9500,
            operatorAmount: 85500,
          },
        },
      ],
    });

    await render(
      <NavigationContainer
        initialState={{
          routes: [
            { name: 'Payment', params: { serviceId: 's1', paymentId: 'p1' } },
          ],
        }}
      >
        <ClientStack />
      </NavigationContainer>,
    );

    expect(await screen.findByText('$95.000')).toBeOnTheScreen();
    expect(
      screen.queryByText(/comisión|para el operador|9\.500|85\.500/i),
    ).not.toBeOnTheScreen();
  });
});
