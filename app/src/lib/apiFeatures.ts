import { meFeaturesResponseSchema, type FeatureFlag } from '@destrabe/shared';
import { api } from './api';

export async function getMyFeatures(): Promise<FeatureFlag[]> {
  const res = await api.get('/api/me/features');
  return meFeaturesResponseSchema.parse(res.data).features;
}
