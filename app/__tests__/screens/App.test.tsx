import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { useFonts } from 'expo-font';
import App from '../../src/App';
import typography from '../../src/lib/typography.json';

jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: jest.fn(),
}));
jest.mock('@rnmapbox/maps', () => ({ setAccessToken: jest.fn() }));

const fonts = jest.mocked(useFonts);

describe('arranque de la app', () => {
  beforeAll(() => {
    process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('espera las fuentes antes de la primera pantalla', async () => {
    fonts.mockReturnValue([false, null]);

    await render(<App />);

    expect(screen.queryByText('Enviar código')).not.toBeOnTheScreen();
  });

  it('con las fuentes listas muestra el ingreso', async () => {
    fonts.mockReturnValue([true, null]);

    await render(<App />);

    expect(await screen.findByText('Enviar código')).toBeOnTheScreen();
  });

  it('si las fuentes fallan, abre igual', async () => {
    fonts.mockReturnValue([false, new Error('sin fuente')]);

    await render(<App />);

    expect(await screen.findByText('Enviar código')).toBeOnTheScreen();
  });

  it('carga todas las familias que usa el tema', async () => {
    fonts.mockReturnValue([true, null]);

    await render(<App />);

    expect(Object.keys(fonts.mock.calls.at(-1)![0] as object).sort()).toEqual(
      Object.values(typography.fontFamily).flat().sort(),
    );
  });
});
