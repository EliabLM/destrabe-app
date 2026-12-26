import {
  listOperatorServicesResponseSchema,
  type OperatorServiceItem,
} from '@destrabe/shared';
import type { ServiceItem } from '../stores/servicesStore';
import { api } from './api';

export interface NoShowReport {
  createdAt: string;
  arrivalMinutes: number | null;
  reportableFrom: string;
}

export interface AssignedService extends Omit<ServiceItem, 'operator'> {
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  noShowReport?: NoShowReport | null;
}

export async function listOperatorServices(): Promise<OperatorServiceItem[]> {
  const res = await api.get('/api/operator/services', {
    params: { limit: 100 },
  });
  return listOperatorServicesResponseSchema.parse(res.data).items;
}

export async function getAssignedService(id: string): Promise<AssignedService> {
  const res = await api.get<AssignedService>(`/services/${id}`);
  return res.data;
}

export async function cancelPaidService(id: string): Promise<void> {
  await api.post(`/services/${id}/cancel`, { expectedRefund: 'FULL' });
}

export async function withdrawFromService(id: string): Promise<void> {
  await api.post(`/services/${id}/withdraw`);
}
