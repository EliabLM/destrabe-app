import type { PhotoConfig } from '@destrabe/shared';
import { api, API_BASE_URL } from './api';
import { authStore } from '../stores/authStore';

const UPLOAD_TIMEOUT_MS = 60_000;

export async function getPhotoConfig(): Promise<PhotoConfig> {
  const res = await api.get<PhotoConfig>('/api/photos');
  return res.data;
}

export async function uploadServicePhoto(
  serviceId: string,
  uri: string,
): Promise<{ id: string }> {
  const file = await (await fetch(uri)).blob();
  const res = await api.post<{ id: string }>(
    `/services/${serviceId}/photos`,
    file,
    {
      headers: { 'Content-Type': 'image/jpeg' },
      timeout: UPLOAD_TIMEOUT_MS,
      transformRequest: [(body: unknown) => body],
    },
  );
  return res.data;
}

export async function deleteServicePhoto(
  serviceId: string,
  photoId: string,
): Promise<void> {
  await api.delete(`/services/${serviceId}/photos/${photoId}`);
}

export function photoSource(serviceId: string, photoId: string) {
  const token = authStore.getState().token;
  return {
    uri: `${API_BASE_URL}/services/${serviceId}/photos/${photoId}`,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  };
}
