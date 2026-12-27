import sharp from 'sharp';

sharp.concurrency(1);
sharp.cache(false);

export const PHOTO_MAX_DIMENSION = 1600;
const MAX_INPUT_PIXELS = 24_000_000;
const JPEG_QUALITY = 80;

export class InvalidImageError extends Error {
  status = 400;
  code = 'INVALID_IMAGE';

  constructor() {
    super('El archivo no es una imagen JPEG, PNG o WebP válida');
    this.name = 'InvalidImageError';
  }
}

function isSupportedImage(buf: Buffer): boolean {
  const jpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8;
  const png =
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp =
    buf.length >= 12 &&
    buf.toString('latin1', 0, 4) === 'RIFF' &&
    buf.toString('latin1', 8, 12) === 'WEBP';
  return jpeg || png || webp;
}

export async function reencodePhoto(input: Buffer): Promise<Buffer> {
  if (!isSupportedImage(input)) throw new InvalidImageError();
  try {
    return await sharp(input, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: 'error',
    })
      .rotate()
      .resize({
        width: PHOTO_MAX_DIMENSION,
        height: PHOTO_MAX_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new InvalidImageError();
  }
}
