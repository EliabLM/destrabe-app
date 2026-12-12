import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { usePolling } from '../src/lib/usePolling';

const INTERVAL_MS = 1_000;

const inNavigation = ({ children }: { children: React.ReactNode }) => (
  <NavigationContainer>{children}</NavigationContainer>
);

const poll = (fetcher: () => Promise<void>) =>
  renderHook(() => usePolling(fetcher, INTERVAL_MS), {
    wrapper: inNavigation,
  });

const nextTurn = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(INTERVAL_MS);
  });

describe('usePolling', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('entrega el fallo a quien lo usa', async () => {
    const failure = new Error('sin red');
    const { result } = await poll(() => Promise.reject(failure));

    await nextTurn();

    expect(result.current).toEqual({ error: failure });
  });

  it('sigue consultando después de un fallo y lo quita al recuperarse', async () => {
    const fetcher = jest
      .fn<Promise<void>, []>()
      .mockRejectedValueOnce(new Error('sin red'))
      .mockResolvedValue(undefined);
    const { result } = await poll(fetcher);
    await act(async () => {});
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.current).toEqual({ error: expect.any(Error) });

    await nextTurn();

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(result.current).toBeNull();
  });
});
