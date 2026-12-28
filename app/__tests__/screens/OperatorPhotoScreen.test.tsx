import React from 'react';
import * as ImagePicker from 'expo-image-picker';
import { render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import { OperatorAccountStack } from '../../src/navigation/OperatorAccountStack';
import OperatorPhotoScreen from '../../src/screens/operator/OperatorPhotoScreen';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

const PHOTOS = { available: true, maxPerService: 3, maxBytes: 5 * 1024 * 1024 };
const ME = 'GET /api/me';
const PUT = 'PUT /api/operator/photo';
const DELETE = 'DELETE /api/operator/photo';

const me = (hasPhoto: boolean, photoVersion = 'v1'): Reply => [
  200,
  {
    user: { id: 'u1' },
    operatorProfile: {
      id: 'op-1',
      truckType: 'Grúa de plataforma',
      licensePlate: 'TKM482',
      hasPhoto,
      photoVersion: hasPhoto ? photoVersion : null,
    },
  },
];

const api = (routes: Record<string, Reply> = {}, available = true) =>
  fakeApi({
    [ME]: me(false),
    'GET /api/photos': [200, { ...PHOTOS, available }],
    ...routes,
  });

const open = () =>
  render(
    <NavigationContainer>
      <OperatorAccountStack />
    </NavigationContainer>,
  );

const button = (name: string) => screen.getByRole('button', { name });

async function openPhotoScreen() {
  await open();
  await userEvent.press(
    await screen.findByRole('button', { name: /Foto de la grúa/ }),
  );
}

beforeEach(() => {
  authStore.setState({
    token: 'token-1',
    user: { id: 'u1', phone: '+573152076648', role: UserRole.OPERATOR },
    hydrated: true,
    profileReady: true,
  });
  jest
    .mocked(ImagePicker.requestCameraPermissionsAsync)
    .mockResolvedValue({ granted: true } as never);
  jest
    .mocked(ImagePicker.launchCameraAsync)
    .mockResolvedValue({ canceled: true } as never);
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValue({ canceled: true } as never);
  global.fetch = jest.fn(async (uri: string) => ({
    blob: async () => ({ from: uri }),
  })) as never;
});

const pick = () =>
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///galeria/grua.jpg', width: 800, height: 600 }],
  } as never);

describe('Cuenta del operador · foto de la grúa', () => {
  it('la fila dice «Sin foto» y abre la pantalla con el aviso de uso', async () => {
    api();
    await openPhotoScreen();

    expect(await screen.findByText('Sin foto')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Los clientes la ven en su cotización y en el servicio, para elegir y reconocer su grúa. Que sea de la grúa, no de usted, y que no se vea la placa.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Opcional. Sin foto, su cotización se ve completa.'),
    ).toBeOnTheScreen();
    expect(button('Tomar foto')).toBeEnabled();
    expect(button('Galería')).toBeEnabled();
  });

  it('la fila dice «Con foto» cuando ya la tiene', async () => {
    api({ [ME]: me(true) });
    await open();

    expect(await screen.findByText('Con foto')).toBeOnTheScreen();
  });

  it('sin bucket en el servidor, la fila no aparece', async () => {
    const { calls } = api({}, false);
    await open();
    await screen.findByText('Cerrar sesión');

    expect(calls).toContain('GET /api/photos');
    expect(screen.queryByText('Foto de la grúa')).toBeNull();
  });

  it('elige una foto de la galería, la reduce y la sube', async () => {
    const { calls } = api({
      [PUT]: [200, { hasPhoto: true, photoVersion: 'nueva' }],
    });
    pick();
    await openPhotoScreen();

    await userEvent.press(
      await screen.findByRole('button', { name: 'Galería' }),
    );

    expect(
      await screen.findByRole('button', { name: 'Quitar' }),
    ).toBeOnTheScreen();
    expect(calls).toContain(PUT);
    expect(global.fetch).toHaveBeenCalledWith(
      'reducida:file:///galeria/grua.jpg',
    );
    const image = screen.getByTestId('operator-photo');
    expect(image.props.source.uri).toBe(
      'http://localhost:3000/api/operators/op-1/photo?v=nueva',
    );
    expect(image.props.source.headers).toEqual({
      Authorization: 'Bearer token-1',
    });
  });

  it('si la subida falla, lo dice y deja volver a intentar', async () => {
    api({ [PUT]: [503, { code: 'PHOTO_STORAGE_UNAVAILABLE' }] });
    pick();
    await openPhotoScreen();

    await userEvent.press(
      await screen.findByRole('button', { name: 'Galería' }),
    );

    expect(
      await screen.findByText(
        'No pudimos guardar la foto. Inténtelo de nuevo.',
      ),
    ).toBeOnTheScreen();
    expect(button('Galería')).toBeEnabled();
    expect(screen.queryByTestId('operator-photo')).toBeNull();
  });

  it('con foto: Cambiar ofrece cámara y galería', async () => {
    api({ [ME]: me(true) });
    await openPhotoScreen();

    expect(await screen.findByTestId('operator-photo')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Tomar foto' })).toBeNull();
    await userEvent.press(button('Cambiar'));

    expect(button('Tomar foto')).toBeEnabled();
    expect(button('Galería')).toBeEnabled();
  });

  it('Quitar pregunta, borra y vuelve al estado sin foto', async () => {
    const { calls } = api({ [ME]: me(true), [DELETE]: [204] });
    await openPhotoScreen();
    await userEvent.press(
      await screen.findByRole('button', { name: 'Quitar' }),
    );

    expect(screen.getByText('¿Quitar la foto de la grúa?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Los clientes dejarán de verla en sus cotizaciones. La borramos de Destrabe.',
      ),
    ).toBeOnTheScreen();
    expect(calls).not.toContain(DELETE);
    await userEvent.press(button('Quitar foto'));

    expect(await screen.findByText('Sin foto')).toBeOnTheScreen();
    expect(calls).toContain(DELETE);
    expect(screen.queryByTestId('operator-photo')).toBeNull();
  });

  it('Volver en la confirmación no borra nada', async () => {
    const { calls } = api({ [ME]: me(true) });
    await openPhotoScreen();
    await userEvent.press(
      await screen.findByRole('button', { name: 'Quitar' }),
    );

    await userEvent.press(button('Volver'));

    expect(calls).not.toContain(DELETE);
    expect(screen.getByTestId('operator-photo')).toBeOnTheScreen();
  });

  it('si la cámara se niega, explica cómo activarla', async () => {
    api();
    jest
      .mocked(ImagePicker.requestCameraPermissionsAsync)
      .mockResolvedValue({ granted: false } as never);
    await openPhotoScreen();

    await userEvent.press(
      await screen.findByRole('button', { name: 'Tomar foto' }),
    );

    expect(
      await screen.findByText(/Destrabe no tiene permiso/),
    ).toBeOnTheScreen();
    expect(button('Abrir Ajustes')).toBeOnTheScreen();
  });

  it('al abrir con foto, la pide con la versión del servidor y no con una fija', async () => {
    api({ [ME]: me(true, 'abc') });
    await openPhotoScreen();

    expect((await screen.findByTestId('operator-photo')).props.source.uri).toBe(
      'http://localhost:3000/api/operators/op-1/photo?v=abc',
    );
  });

  it('si no se sabe si hay fotos, lo dice y Reintentar lo vuelve a consultar', async () => {
    api({ 'GET /api/photos': 'offline' });
    await render(
      <NavigationContainer>
        <OperatorPhotoScreen />
      </NavigationContainer>,
    );

    expect(
      await screen.findByText('No pudimos revisar si hay fotos disponibles.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Sin foto')).toBeNull();
    api({});
    await userEvent.press(button('Reintentar'));

    expect(await screen.findByText('Sin foto')).toBeOnTheScreen();
  });
});
