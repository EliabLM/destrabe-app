import axios from 'axios';
import { create } from 'zustand';
import { MAX_SERVICE_PHOTOS } from '@destrabe/shared';
import { uploadServicePhoto } from '../lib/apiPhotos';

export interface PendingPhoto {
  id: string;
  uri: string;
  status: 'uploading' | 'failed';
  reason?: string;
}

function reasonFor(error: unknown): string {
  if (!axios.isAxiosError(error) || !error.response) {
    return 'Revise su conexión.';
  }
  const { status, data } = error.response;
  const code = (data as { code?: string } | undefined)?.code;
  if (status === 409 && code === 'PHOTOS_LOCKED') {
    return 'Ya no se pueden cambiar las fotos.';
  }
  if (status === 409) {
    return `Ya tiene ${MAX_SERVICE_PHOTOS} fotos en la solicitud.`;
  }
  if (status === 413) return 'La foto pesa demasiado.';
  if (status === 429) {
    return 'Espere un momento: se subieron muchas fotos seguidas.';
  }
  if (status === 503) return 'Las fotos no están disponibles ahora.';
  return 'Revise su conexión.';
}

export interface PendingPhotosState {
  byService: Record<string, PendingPhoto[]>;
  uploaded: number;
  enqueue: (serviceId: string, uris: string[]) => void;
  retry: (serviceId: string) => void;
  discard: (serviceId: string, id: string) => void;
  clear: (serviceId: string) => void;
}

let sequence = 0;

export const pendingPhotosStore = create<PendingPhotosState>((set, get) => {
  const update = (
    serviceId: string,
    change: (photos: PendingPhoto[]) => PendingPhoto[],
  ) =>
    set((state) => {
      const photos = change(state.byService[serviceId] ?? []);
      const byService = { ...state.byService };
      if (photos.length > 0) byService[serviceId] = photos;
      else delete byService[serviceId];
      return { byService };
    });

  const mark = (
    serviceId: string,
    id: string,
    status: PendingPhoto['status'],
    reason?: string,
  ) =>
    update(serviceId, (photos) =>
      photos.map((photo) =>
        photo.id === id ? { ...photo, status, reason } : photo,
      ),
    );

  const send = async (serviceId: string, photos: PendingPhoto[]) => {
    for (const photo of photos) {
      try {
        await uploadServicePhoto(serviceId, photo.uri);
        update(serviceId, (all) => all.filter((p) => p.id !== photo.id));
        set((state) => ({ uploaded: state.uploaded + 1 }));
      } catch (error) {
        mark(serviceId, photo.id, 'failed', reasonFor(error));
      }
    }
  };

  return {
    byService: {},
    uploaded: 0,
    enqueue: (serviceId, uris) => {
      const added = uris.slice(0, MAX_SERVICE_PHOTOS).map((uri) => ({
        id: `local-${++sequence}`,
        uri,
        status: 'uploading' as const,
      }));
      update(serviceId, (photos) => [...photos, ...added]);
      void send(serviceId, added);
    },
    retry: (serviceId) => {
      const failed = (get().byService[serviceId] ?? []).filter(
        (photo) => photo.status === 'failed',
      );
      for (const photo of failed) mark(serviceId, photo.id, 'uploading');
      void send(serviceId, failed);
    },
    discard: (serviceId, id) =>
      update(serviceId, (photos) => photos.filter((p) => p.id !== id)),
    clear: (serviceId) => update(serviceId, () => []),
  };
});
