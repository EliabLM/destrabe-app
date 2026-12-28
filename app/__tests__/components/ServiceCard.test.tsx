import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { ServiceCard } from '../../src/components/ServiceCard';
import { Text } from '../../src/components/ui/text';

const service = {
  id: 's1',
  type: 'TRANSFER',
  status: 'QUOTED',
  originLat: 10.4236,
  originLng: -75.5478,
  description: 'Llevar la moto al taller.',
  createdAt: new Date(2026, 8, 30, 8, 0).toISOString(),
};

describe('ServiceCard', () => {
  it('muestra tipo, estado, descripción, lugar y fecha', async () => {
    await render(<ServiceCard service={service} />);

    expect(screen.getByText('Traslado')).toBeOnTheScreen();
    expect(screen.getByText('Cotizado')).toBeOnTheScreen();
    expect(screen.getByText('Llevar la moto al taller.')).toBeOnTheScreen();
    expect(screen.getByText('10.4236, -75.5478')).toBeOnTheScreen();
    expect(screen.getByText('30-sept-2026')).toBeOnTheScreen();
  });

  it('muestra el vehículo, o que no está especificado', async () => {
    const { rerender } = await render(
      <ServiceCard
        service={{
          ...service,
          vehicleType: 'CAR',
          vehicleDescription: 'Chevrolet Spark',
        }}
      />,
    );
    expect(screen.getByText('Automóvil · Chevrolet Spark')).toBeOnTheScreen();

    await rerender(
      <ServiceCard
        service={{ ...service, vehicleType: null, vehicleDescription: null }}
      />,
    );
    expect(screen.getByText('Vehículo sin especificar')).toBeOnTheScreen();

    await rerender(<ServiceCard service={service} />);
    expect(screen.getByText('Vehículo sin especificar')).toBeOnTheScreen();
  });

  it('con onPress abre el servicio', async () => {
    const onPress = jest.fn();
    await render(<ServiceCard service={service} onPress={onPress} />);

    await userEvent.press(screen.getByRole('button'));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('permite ocultar el lugar, cambiar la fecha y añadir un pie', async () => {
    await render(
      <ServiceCard
        service={{ ...service, type: 'BREAKDOWN', description: null }}
        showLocation={false}
        when="Hace 2 min"
      >
        <Text>Sin cotizaciones</Text>
      </ServiceCard>,
    );

    expect(screen.getByText('Varada')).toBeOnTheScreen();
    expect(screen.getByText('Hace 2 min')).toBeOnTheScreen();
    expect(screen.getByText('Sin cotizaciones')).toBeOnTheScreen();
    expect(screen.queryByText('10.4236, -75.5478')).not.toBeOnTheScreen();
    expect(screen.queryByText('30-sept-2026')).not.toBeOnTheScreen();
  });
});
