import {
  listOperatorServicesResponseSchema,
  type OperatorServiceItem,
} from '@destrabe/shared';
import { api } from './api';

/**
 * Servicios ACTIVE asignados al operador de la sesión.
 * GET /api/operator/services?status=ACTIVE (requiere el flag serviciosOperador)
 */
export async function listActiveOperatorServices(): Promise<
  OperatorServiceItem[]
> {
  const res = await api.get('/api/operator/services', {
    params: { status: 'ACTIVE' },
  });
  return listOperatorServicesResponseSchema.parse(res.data).items;
}
