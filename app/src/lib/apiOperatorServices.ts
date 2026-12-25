import {
  listOperatorServicesResponseSchema,
  type OperatorServiceItem,
} from '@destrabe/shared';
import { api } from './api';

export async function listOperatorServices(): Promise<OperatorServiceItem[]> {
  const res = await api.get('/api/operator/services', {
    params: { limit: 100 },
  });
  return listOperatorServicesResponseSchema.parse(res.data).items;
}
