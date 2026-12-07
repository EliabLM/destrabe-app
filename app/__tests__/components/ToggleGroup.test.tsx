import React, { useState } from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { Route, Wrench } from 'lucide-react-native';
import { ToggleGroup } from '../../src/components/ui/toggle-group';

const OPTIONS = [
  { value: 'BREAKDOWN', label: 'Avería', icon: Wrench },
  { value: 'TRANSFER', label: 'Traslado', icon: Route },
];

function Controlled({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState('BREAKDOWN');
  return (
    <ToggleGroup
      accessibilityLabel="Tipo de servicio"
      options={OPTIONS}
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

const option = (name: string) => screen.getByRole('radio', { name });

describe('ToggleGroup', () => {
  it('cambia la opción elegida', async () => {
    const onChange = jest.fn();
    await render(<Controlled onChange={onChange} />);
    expect(option('Avería')).toBeChecked();

    await userEvent.press(option('Traslado'));

    expect(option('Traslado')).toBeChecked();
    expect(option('Avería')).not.toBeChecked();
    expect(onChange).toHaveBeenCalledWith('TRANSFER');
  });

  it('tocar la elegida no la quita', async () => {
    const onChange = jest.fn();
    await render(<Controlled onChange={onChange} />);

    await userEvent.press(option('Avería'));

    expect(option('Avería')).toBeChecked();
    expect(onChange).not.toHaveBeenCalled();
  });
});
