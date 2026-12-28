import React from 'react';
import { render, screen, userEvent } from '@testing-library/react-native';
import { PhotoAdder } from '../../src/components/photos/PhotoAdder';
import { takePhoto } from '../../src/lib/pickPhoto';

jest.mock('../../src/lib/pickPhoto', () => ({
  takePhoto: jest.fn(),
  chooseFromGallery: jest.fn(),
}));

describe('PhotoAdder', () => {
  beforeEach(() => jest.clearAllMocks());

  it('avisa que terminó antes de agregar las fotos', async () => {
    const calls: string[] = [];
    const onAdd = jest.fn(() => calls.push('add'));
    const onBusyChange = jest.fn((busy: boolean) => calls.push(`busy:${busy}`));
    jest.mocked(takePhoto).mockResolvedValue({ uris: ['file:///a.jpg'] });
    await render(
      <PhotoAdder remaining={3} onAdd={onAdd} onBusyChange={onBusyChange} />,
    );

    await userEvent.press(screen.getByRole('button', { name: 'Tomar foto' }));

    expect(calls.slice(calls.indexOf('busy:true'))).toEqual([
      'busy:true',
      'busy:false',
      'add',
    ]);
  });

  it('avisa que terminó también si la reducción falla', async () => {
    const onBusyChange = jest.fn();
    jest.mocked(takePhoto).mockRejectedValue(new Error('falla'));
    await render(
      <PhotoAdder
        remaining={3}
        onAdd={jest.fn()}
        onBusyChange={onBusyChange}
      />,
    );

    await userEvent.press(screen.getByRole('button', { name: 'Tomar foto' }));

    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });
});
