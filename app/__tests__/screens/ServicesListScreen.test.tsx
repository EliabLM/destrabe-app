import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import ServicesListScreen from '../../src/screens/client/ServicesListScreen';
import { authStore } from '../../src/stores/authStore';
import { fakeApi } from '../helpers/fakeApi';

describe('Mis servicios', () => {
  beforeEach(() => {
    authStore.setState({
      token: 'token-1',
      user: { id: 'u1', phone: '+573001112233', role: UserRole.CLIENT },
      hydrated: true,
    });
  });

  it('muestra la fecha del servicio en formato de Colombia', async () => {
    fakeApi({
      'GET /services': [
        200,
        {
          items: [
            {
              id: 's1',
              type: 'BREAKDOWN',
              status: 'PENDING',
              originLat: 4.65,
              originLng: -74.1,
              description: 'No enciende',
              createdAt: new Date(2026, 8, 30, 8, 0).toISOString(),
            },
          ],
          nextCursor: null,
        },
      ],
    });

    await render(
      <NavigationContainer>
        <ServicesListScreen />
      </NavigationContainer>,
    );

    expect(await screen.findByText('No enciende')).toBeOnTheScreen();
    expect(screen.getByText('30-sept-2026')).toBeOnTheScreen();
  });
});
