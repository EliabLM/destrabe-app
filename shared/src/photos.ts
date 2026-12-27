export const MAX_SERVICE_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export interface PhotoConfig {
  available: boolean;
  maxPerService: number;
  maxBytes: number;
}

export interface ServicePhotoRef {
  id: string;
}
