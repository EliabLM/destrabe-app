import { api } from './api';

export interface MeResponse {
  user: {
    id: string;
    phoneNumber: string;
    role: string;
    email?: string | null;
    name?: string | null;
  };
  clientProfile?: {
    id: string;
    userId: string;
  } | null;
  operatorProfile?: {
    id: string;
    userId: string;
    truckType: string;
    licensePlate: string;
    photoUrl?: string | null;
    available: boolean;
    lastLatitude?: number | null;
    lastLongitude?: number | null;
    rating?: number | null;
  } | null;
}

/**
 * Get current user with profiles.
 * GET /api/me
 * `token`: para validar una sesión antes de guardarla.
 */
export async function getMe(token?: string): Promise<MeResponse> {
  const res = await api.get<MeResponse>(
    '/api/me',
    token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  );
  return res.data;
}

/**
 * Elimina (anonimiza) la cuenta del usuario con sesión.
 * DELETE /api/me
 */
export async function deleteAccount(): Promise<void> {
  await api.delete('/api/me');
}
