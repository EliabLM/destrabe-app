import {
  listOperatorServicesResponseSchema,
  type OperatorServiceItem,
} from '@destrabe/shared';
import { api } from './api';

export async function listActiveOperatorServices(): Promise<
  OperatorServiceItem[]
> {
  const res = await api.get('/api/operator/services', {
    params: { status: 'ACTIVE' },
  });
  return listOperatorServicesResponseSchema.parse(res.data).items;
}
