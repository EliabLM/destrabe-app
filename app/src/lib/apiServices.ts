import { api } from './api';
import type { ListServicesResponse, VehicleType } from '@destrabe/shared';
import type { ServiceItem } from '../stores/servicesStore';

export interface CreateServiceInput {
  type: 'BREAKDOWN' | 'TRANSFER';
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  originReference?: string;
  destReference?: string;
  description?: string;
  photoUrl?: string;
  vehicleType: VehicleType;
  vehicleDescription: string;
}

export interface CreateServiceResponse {
  id: string;
  status: string;
  expiresAt: string;
  type: string;
  originLat: number;
  originLng: number;
}

export async function listMyServices(
  cursor?: string,
): Promise<ListServicesResponse> {
  const res = await api.get<ListServicesResponse>('/services', {
    params: cursor ? { cursor } : {},
  });
  return res.data;
}

export async function getService(id: string): Promise<ServiceItem> {
  const res = await api.get<ServiceItem>(`/services/${id}`);
  return res.data;
}

export async function createService(
  data: CreateServiceInput,
): Promise<CreateServiceResponse> {
  const res = await api.post<CreateServiceResponse>('/services', data);
  return res.data;
}

export async function updateServiceStatus(
  id: string,
  status: string,
): Promise<unknown> {
  const res = await api.patch(`/services/${id}/status`, { status });
  return res.data;
}

export async function getNearbyServices(
  lat: number,
  lng: number,
  radiusKm?: number,
): Promise<ServiceItem[]> {
  const res = await api.get<ServiceItem[]>('/services/nearby', {
    params: { lat, lng, radiusKm: radiusKm ?? 5 },
  });
  return res.data;
}
