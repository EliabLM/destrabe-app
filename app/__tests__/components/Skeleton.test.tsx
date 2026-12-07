import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { SkeletonCard } from '../../src/components/ui/skeleton';

describe('Skeleton', () => {
  it('la tarjeta de carga se anuncia como «Cargando»', async () => {
    await render(<SkeletonCard />);

    expect(
      screen.getByRole('progressbar', { name: 'Cargando' }),
    ).toBeOnTheScreen();
  });
});
