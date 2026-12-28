import { useEffect, useState } from 'react';
import type { PhotoConfig } from '@destrabe/shared';
import { getPhotoConfig } from './apiPhotos';

export function usePhotoConfig(): PhotoConfig | null {
  const [config, setConfig] = useState<PhotoConfig | null>(null);
  useEffect(() => {
    let active = true;
    getPhotoConfig().then(
      (loaded) => {
        if (active) setConfig(loaded);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);
  return config?.available ? config : null;
}
