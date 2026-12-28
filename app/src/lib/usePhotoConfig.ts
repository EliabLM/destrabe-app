import { useCallback, useEffect, useState } from 'react';
import type { PhotoConfig } from '@destrabe/shared';
import { getPhotoConfig } from './apiPhotos';

export type PhotoConfigState =
  | { status: 'loading' }
  | { status: 'failed'; retry: () => void }
  | { status: 'unavailable' }
  | { status: 'ready'; config: PhotoConfig };

export function usePhotoConfigState(enabled = true): PhotoConfigState {
  const [state, setState] = useState<
    Exclude<PhotoConfigState, { status: 'failed' }> | { status: 'failed' }
  >({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    getPhotoConfig().then(
      (config) => {
        if (!active) return;
        setState(
          config.available
            ? { status: 'ready', config }
            : { status: 'unavailable' },
        );
      },
      () => {
        if (active) setState({ status: 'failed' });
      },
    );
    return () => {
      active = false;
    };
  }, [enabled, attempt]);
  return state.status === 'failed' ? { status: 'failed', retry } : state;
}

export function usePhotoConfig(enabled = true): PhotoConfig | null {
  const state = usePhotoConfigState(enabled);
  return state.status === 'ready' ? state.config : null;
}
