import { create } from 'zustand';
import { isFeatureFlag, type FeatureFlag } from '@destrabe/shared';
import { secureStorage } from '../lib/secureStorage';
import { getMyFeatures } from '../lib/apiFeatures';

export interface FeaturesState {
  userId: string | null;
  features: FeatureFlag[];
  load: (userId: string) => Promise<void>;
  reset: () => void;
}

interface CachedFeatures {
  userId: string;
  features: FeatureFlag[];
}

async function readCache(userId: string): Promise<FeatureFlag[]> {
  try {
    const raw = await secureStorage.getFeatures();
    if (!raw) return [];
    const cached = JSON.parse(raw) as Partial<CachedFeatures>;
    if (cached.userId !== userId || !Array.isArray(cached.features)) return [];
    return cached.features.filter(isFeatureFlag);
  } catch {
    return [];
  }
}

export const featuresStore = create<FeaturesState>((set, get) => ({
  userId: null,
  features: [],

  load: async (userId: string) => {
    set({ userId, features: [] });
    const cached = await readCache(userId);
    if (get().userId !== userId) return;
    set({ features: cached });
    try {
      const features = await getMyFeatures();
      if (get().userId !== userId) return;
      set({ features });
      const cache: CachedFeatures = { userId, features };
      await secureStorage.setFeatures(JSON.stringify(cache));
    } catch {
      // Error al pedirlos: se quedan los últimos valores conocidos.
    }
  },

  reset: () => set({ userId: null, features: [] }),
}));

export function useFeature(flag: FeatureFlag): boolean {
  return featuresStore((s) => s.features.includes(flag));
}
