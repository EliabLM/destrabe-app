import type { VehicleType } from '@destrabe/shared';
import { api } from './api';

export interface CreateOperatorProfileInput {
  truckType: string;
  licensePlate: string;
  vehicleTypes: VehicleType[];
  photoUrl?: string;
  available?: boolean;
  lastLatitude?: number;
  lastLongitude?: number;
}

export async function createOperatorProfile(
  data: CreateOperatorProfileInput,
): Promise<unknown> {
  const res = await api.post('/api/operator/profile', data);
  return res.data;
}

export async function updateLocation(
  data:
    | { available: false }
    | { lastLatitude: number; lastLongitude: number; available?: boolean },
): Promise<unknown> {
  const res = await api.patch('/api/operator/location', data);
  return res.data;
}
