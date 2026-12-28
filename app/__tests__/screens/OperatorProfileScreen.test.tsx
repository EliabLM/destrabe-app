import React from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { UserRole } from '@destrabe/shared';
import { OnboardingStack } from '../../src/navigation/OnboardingStack';
import { authStore } from '../../src/stores/authStore';
import { fakeApi, type Reply } from '../helpers/fakeApi';

const PLATE_ERROR = 'Revise la placa: formato AAA123 o AAA12B, sin guiones.';

const api = (post?: Reply) =>
  fakeApi({
    'GET /api/me': [200, { user: {}, operatorProfile: null }],
    ...(post && { 'POST /api/operator/profile': post }),
  });

async function open() {
  await render(
    <NavigationContainer>
      <OnboardingStack />
    </NavigationContainer>,
  );
  await userEvent.press(await screen.findByText('Continuar'));
}

const submit = () => screen.getByRole('button', { name: 'Crear perfil' });
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const check = (name: string) =>
  userEvent.press(screen.getByRole('checkbox', { name }));
async function fill(plate = 'tkm482') {
  await type('Tipo de grúa *', 'Grúa de plataforma');
  await type('Placa *', plate);
  await check('Automóvil');
}

describe('Perfil de operador', () => {
  beforeEach(() => {
    authStore.setState({
      token: 'token-1',
      user: { id: 'u1', phone: '+573001112233', role: UserRole.OPERATOR },
      hydrated: true,
      profileReady: false,
      sessionError: null,
    });
  });

  it('pide tipo y placa antes de dejar crear, sin repetir el título', async () => {
    api();
    await open();

    expect(screen.queryByText(/perfil de operador/i)).not.toBeOnTheScreen();
    expect(screen.getByText('Formato AAA123 o AAA12B.')).toBeVisible();
    expect(submit()).toBeDisabled();
    expect(
      screen.getByText('Complete el tipo de grúa y la placa.'),
    ).toBeVisible();

    await fill();
    expect(submit()).toBeEnabled();
  });

  it('una placa mal escrita se avisa y no se envía', async () => {
    const { calls } = api();
    await open();
    await fill('TK-482');

    await userEvent.press(submit());

    expect(screen.getByText(PLATE_ERROR)).toBeVisible();
    expect(calls).toEqual(['GET /api/me', 'GET /api/photos']);
  });

  it('al guardar muestra "Creando perfil…" y no se puede repetir', async () => {
    api('pending');
    await open();
    await fill();

    await userEvent.press(submit());

    expect(
      screen.getByRole('button', { name: 'Creando perfil…' }),
    ).toBeDisabled();
    expect(screen.getByLabelText('Placa *')).toHaveProp('editable', false);
  });

  it('si falla, avisa y conserva lo escrito', async () => {
    api('offline');
    await open();
    await fill();

    await userEvent.press(submit());

    expect(await screen.findByText(/Revise su internet/)).toBeVisible();
    expect(screen.getByLabelText('Placa *')).toHaveProp('value', 'tkm482');
    expect(submit()).toBeEnabled();
  });

  it('crea el perfil, con la disponibilidad elegida, y entra', async () => {
    const { bodies } = api([201, {}]);
    await open();
    await fill();
    await userEvent.press(
      screen.getByRole('switch', { name: 'Quedar disponible al terminar' }),
    );

    await userEvent.press(submit());

    expect(bodies.at(-1)).toEqual({
      truckType: 'Grúa de plataforma',
      licensePlate: 'tkm482',
      vehicleTypes: ['CAR'],
      available: true,
    });
    expect(authStore.getState().profileReady).toBe(true);
  });

  it('si el servidor dice que ya tiene perfil, entra', async () => {
    api([409, { code: 'PROFILE_ALREADY_EXISTS' }]);
    await open();
    await fill();

    await userEvent.press(submit());

    expect(authStore.getState().profileReady).toBe(true);
  });

  it('pide los vehículos que carga y no crea el perfil sin ninguno', async () => {
    const { calls } = api([201, {}]);
    await open();

    expect(screen.getByText('Vehículos que carga *')).toBeVisible();
    expect(
      screen.getByText(
        'Solo recibirá solicitudes de los tipos que marque. Puede cambiarlos en Cuenta.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Incluye motocarro y cuatrimoto')).toBeVisible();
    await type('Tipo de grúa *', 'Grúa de plataforma');
    await type('Placa *', 'tkm482');

    await userEvent.press(submit());

    expect(
      screen.getByText('Marque al menos un tipo de vehículo.'),
    ).toBeVisible();
    expect(calls).toEqual(['GET /api/me', 'GET /api/photos']);

    await check('Camioneta o SUV');
    expect(
      screen.queryByText('Marque al menos un tipo de vehículo.'),
    ).not.toBeOnTheScreen();
  });

  it('envía los tipos marcados en el orden de la lista', async () => {
    const { bodies } = api([201, {}]);
    await open();
    await fill();
    await check('Camión o bus');
    await check('Moto');
    await check('Camión o bus');

    await userEvent.press(submit());

    expect(bodies.at(-1)).toMatchObject({
      vehicleTypes: ['MOTORCYCLE', 'CAR'],
    });
  });

  describe('foto de la grúa (#296)', () => {
    const PUT = 'PUT /api/operator/photo';
    const withPhotos = (routes: Record<string, Reply> = {}) =>
      fakeApi({
        'GET /api/me': [200, { user: {}, operatorProfile: null }],
        'GET /api/photos': [
          200,
          { available: true, maxPerService: 3, maxBytes: 5 * 1024 * 1024 },
        ],
        'POST /api/operator/profile': [201, {}],
        ...routes,
      });

    beforeEach(() => {
      jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
        canceled: false,
        assets: [{ uri: 'file:///galeria/grua.jpg', width: 800, height: 600 }],
      } as never);
      global.fetch = jest.fn(async (uri: string) => ({
        blob: async () => ({ from: uri }),
      })) as never;
    });

    it('ya no pide un enlace: ofrece la foto, opcional y de la grúa', async () => {
      withPhotos();
      await open();

      expect(
        await screen.findByText('Foto de la grúa (opcional)'),
      ).toBeVisible();
      expect(
        screen.getByText(
          /Que sea de la grúa, no de usted, y que no se vea la placa\./,
        ),
      ).toBeVisible();
      expect(screen.queryByLabelText(/enlace/)).toBeNull();
      expect(screen.getByRole('button', { name: 'Tomar foto' })).toBeEnabled();
    });

    it('sin bucket en el servidor, no ofrece la foto', async () => {
      fakeApi({
        'GET /api/me': [200, { user: {}, operatorProfile: null }],
        'GET /api/photos': [
          200,
          { available: false, maxPerService: 3, maxBytes: 1 },
        ],
      });
      await open();
      await screen.findByText('Quedar disponible al terminar');

      expect(screen.queryByText('Foto de la grúa (opcional)')).toBeNull();
    });

    it('la foto elegida se sube después de crear el perfil', async () => {
      const { calls } = withPhotos({ [PUT]: [200, { hasPhoto: true }] });
      await open();
      await fill();
      await userEvent.press(
        await screen.findByRole('button', { name: 'Galería' }),
      );
      expect(
        await screen.findByRole('button', { name: 'Quitar' }),
      ).toBeVisible();

      await userEvent.press(submit());

      expect(calls.indexOf(PUT)).toBeGreaterThan(
        calls.indexOf('POST /api/operator/profile'),
      );
      expect(authStore.getState().profileReady).toBe(true);
    });

    it('se puede quitar antes de crear el perfil', async () => {
      const { calls } = withPhotos();
      await open();
      await fill();
      await userEvent.press(
        await screen.findByRole('button', { name: 'Galería' }),
      );

      await userEvent.press(
        await screen.findByRole('button', { name: 'Quitar' }),
      );
      await userEvent.press(submit());

      expect(calls).not.toContain(PUT);
      expect(authStore.getState().profileReady).toBe(true);
    });

    it('si la foto falla, avisa que el perfil quedó sin foto y entra al continuar', async () => {
      const { calls } = withPhotos({ [PUT]: 'offline' });
      await open();
      await fill();
      await userEvent.press(
        await screen.findByRole('button', { name: 'Galería' }),
      );
      await screen.findByRole('button', { name: 'Quitar' });

      await userEvent.press(submit());

      expect(calls).toContain(PUT);
      expect(
        await screen.findByText(
          'Su perfil quedó creado, pero la foto no se subió. Puede subirla desde Cuenta › Foto de la grúa.',
        ),
      ).toBeVisible();
      expect(authStore.getState().profileReady).toBe(false);
      expect(screen.queryByRole('button', { name: 'Crear perfil' })).toBeNull();

      await userEvent.press(screen.getByRole('button', { name: 'Continuar' }));

      expect(authStore.getState().profileReady).toBe(true);
    });

    it('si ya tenía perfil, también intenta subir la foto', async () => {
      const { calls } = withPhotos({
        'POST /api/operator/profile': [409, { code: 'PROFILE_ALREADY_EXISTS' }],
        [PUT]: [200, { hasPhoto: true, photoVersion: 'v1' }],
      });
      await open();
      await fill();
      await userEvent.press(
        await screen.findByRole('button', { name: 'Galería' }),
      );
      await screen.findByRole('button', { name: 'Quitar' });

      await userEvent.press(submit());

      expect(calls).toContain(PUT);
      expect(authStore.getState().profileReady).toBe(true);
    });
  });
});
