import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({
  token: null as string | null,
  userId: null as string | null,
}));
const getMeMock = vi.hoisted(() => vi.fn());
const signOutMock = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/secureStorage', () => ({
  secureStorage: {
    getToken: async () => storage.token,
    setToken: async (token: string) => {
      storage.token = token;
    },
    setUserId: async (id: string) => {
      storage.userId = id;
    },
    clearAll: async () => {
      storage.token = null;
      storage.userId = null;
    },
  },
}));
vi.mock('../src/lib/apiMe', () => ({ getMe: getMeMock }));
vi.mock('../src/lib/apiAuth', () => ({ otpSignOut: signOutMock }));
const featuresLoadMock = vi.hoisted(() => vi.fn());
const featuresResetMock = vi.hoisted(() => vi.fn());
vi.mock('../src/stores/featuresStore', () => ({
  featuresStore: {
    getState: () => ({ load: featuresLoadMock, reset: featuresResetMock }),
  },
}));
import { authStore } from '../src/stores/authStore';
import { operatorStore } from '../src/stores/operatorStore';
import { UserRole, VehicleType } from '@destrabe/shared';

beforeEach(() => {
  storage.token = null;
  storage.userId = null;
  getMeMock.mockReset();
  signOutMock.mockReset();
  featuresLoadMock.mockReset();
  featuresResetMock.mockReset();
  authStore.setState({
    token: null,
    user: null,
    role: null,
    hydrated: false,
    profileReady: false,
    sessionError: null,
  });
});

describe('ciclo de sesión móvil', () => {
  it('rehidrata usuario y perfil a partir del token guardado', async () => {
    storage.token = 'signed-token';
    getMeMock.mockResolvedValue({
      user: { id: 'u1', phoneNumber: '+573001112233', role: 'OPERATOR' },
      operatorProfile: { id: 'op1' },
    });
    await authStore.getState().hydrate();
    expect(authStore.getState()).toMatchObject({
      hydrated: true,
      token: 'signed-token',
      user: { id: 'u1', role: 'OPERATOR' },
      profileReady: true,
    });
    expect(featuresLoadMock).toHaveBeenCalledWith('u1');
  });

  it('mantiene onboarding de vehículo tras reinicio si OPERATOR solo tiene perfil cliente', async () => {
    storage.token = 'signed-token';
    getMeMock.mockResolvedValue({
      user: { id: 'u1', phoneNumber: '+56912345678', role: 'OPERATOR' },
      clientProfile: { id: 'cl1' },
      operatorProfile: null,
    });
    await authStore.getState().hydrate();
    expect(authStore.getState()).toMatchObject({
      hydrated: true,
      token: 'signed-token',
      user: { role: 'OPERATOR' },
      profileReady: false,
    });
  });

  it('abre el recorrido del operador tras reinicio cuando existe perfil operador además del cliente', async () => {
    storage.token = 'signed-token';
    getMeMock.mockResolvedValue({
      user: { id: 'u1', phoneNumber: '+56912345678', role: 'OPERATOR' },
      clientProfile: { id: 'cl1' },
      operatorProfile: { id: 'op1' },
    });
    await authStore.getState().hydrate();
    expect(authStore.getState()).toMatchObject({
      hydrated: true,
      user: { role: 'OPERATOR' },
      profileReady: true,
    });
  });

  it('borra el token persistido ante un 401', async () => {
    storage.token = 'expired-token';
    getMeMock.mockRejectedValue({
      isAxiosError: true,
      response: { status: 401 },
    });
    await authStore.getState().hydrate();
    expect(authStore.getState()).toMatchObject({
      hydrated: true,
      token: null,
      user: null,
      sessionError: null,
    });
    expect(storage.token).toBeNull();
  });

  it('un 404 de /api/me borra la sesión local', async () => {
    storage.token = 'signed-token';
    getMeMock.mockRejectedValue({
      isAxiosError: true,
      response: { status: 404 },
    });
    await authStore.getState().hydrate();
    expect(authStore.getState()).toMatchObject({
      token: null,
      user: null,
      sessionError: null,
    });
    expect(storage.token).toBeNull();
  });

  it('un 503 conserva la sesión para reintentar', async () => {
    storage.token = 'signed-token';
    getMeMock.mockRejectedValue({
      isAxiosError: true,
      response: { status: 503 },
    });
    await authStore.getState().hydrate();
    expect(authStore.getState()).toMatchObject({
      token: 'signed-token',
      sessionError: 'unreachable',
    });
  });

  it('logout sin red limpia la sesión local sin lanzar', async () => {
    await authStore.getState().login('signed-token', {
      id: 'u1',
      phone: '+573001112233',
      role: UserRole.CLIENT,
    });
    signOutMock.mockRejectedValue({ isAxiosError: true });
    await expect(authStore.getState().logout()).resolves.toBeUndefined();
    expect(authStore.getState().token).toBeNull();
    expect(storage.token).toBeNull();
  });

  it('cerrar sesión olvida los vehículos que carga el operador', async () => {
    await authStore.getState().login('signed-token', {
      id: 'u1',
      phone: '+573001112233',
      role: UserRole.OPERATOR,
    });
    operatorStore.setState({ vehicleTypes: [VehicleType.CAR], notice: 'x' });
    signOutMock.mockResolvedValue(undefined);

    await authStore.getState().logout();

    expect(operatorStore.getState()).toMatchObject({
      vehicleTypes: null,
      notice: null,
    });
  });

  it('un error de red no borra la sesión: queda para reintentar', async () => {
    storage.token = 'signed-token';
    getMeMock.mockRejectedValue({ isAxiosError: true, code: 'ERR_NETWORK' });
    await authStore.getState().hydrate();
    expect(authStore.getState()).toMatchObject({
      hydrated: true,
      token: 'signed-token',
      user: null,
      sessionError: 'unreachable',
    });
    expect(storage.token).toBe('signed-token');
  });

  it('reintentar tras un fallo de red recupera la sesión', async () => {
    storage.token = 'signed-token';
    getMeMock.mockRejectedValueOnce({ isAxiosError: true });
    await authStore.getState().hydrate();
    getMeMock.mockResolvedValue({
      user: { id: 'u1', phoneNumber: '+573001112233', role: 'CLIENT' },
    });
    await authStore.getState().hydrate();
    expect(authStore.getState()).toMatchObject({
      user: { id: 'u1' },
      sessionError: null,
    });
  });

  it('revoca la sesión antes de limpiar el estado al cerrar sesión', async () => {
    await authStore.getState().login('signed-token', {
      id: 'u1',
      phone: '+573001112233',
      role: UserRole.CLIENT,
    });
    signOutMock.mockImplementation(async () => {
      expect(storage.token).toBe('signed-token');
    });
    expect(featuresLoadMock).toHaveBeenCalledWith('u1');
    await authStore.getState().logout();
    expect(signOutMock).toHaveBeenCalledOnce();
    expect(storage.token).toBeNull();
    expect(featuresResetMock).toHaveBeenCalled();
  });
});
