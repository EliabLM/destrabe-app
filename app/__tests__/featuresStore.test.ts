import { beforeEach, describe, expect, it, vi } from 'vitest';

const getFeaturesMock = vi.hoisted(() => vi.fn());
const setFeaturesMock = vi.hoisted(() => vi.fn());
const getMyFeaturesMock = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/secureStorage', () => ({
  secureStorage: {
    getFeatures: getFeaturesMock,
    setFeatures: setFeaturesMock,
  },
}));
vi.mock('../src/lib/apiFeatures', () => ({ getMyFeatures: getMyFeaturesMock }));
import { featuresStore } from '../src/stores/featuresStore';

beforeEach(() => {
  getFeaturesMock.mockReset();
  setFeaturesMock.mockReset();
  getMyFeaturesMock.mockReset();
  featuresStore.getState().reset();
});

describe('feature flags ante un fallo', () => {
  it('deja los últimos conocidos si falla la consulta', async () => {
    getFeaturesMock.mockResolvedValue(
      JSON.stringify({ userId: 'u1', features: ['pagoSimulado'] }),
    );
    getMyFeaturesMock.mockRejectedValue({ isAxiosError: true });
    await expect(featuresStore.getState().load('u1')).resolves.toBeUndefined();
    expect(featuresStore.getState().features).toEqual(['pagoSimulado']);
    expect(setFeaturesMock).not.toHaveBeenCalled();
  });

  it('deja los nuevos si no se pueden guardar', async () => {
    getFeaturesMock.mockResolvedValue(null);
    getMyFeaturesMock.mockResolvedValue(['pagoSimulado']);
    setFeaturesMock.mockRejectedValue(new Error('sin espacio'));
    await expect(featuresStore.getState().load('u1')).resolves.toBeUndefined();
    expect(featuresStore.getState().features).toEqual(['pagoSimulado']);
  });
});
