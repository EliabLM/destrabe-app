import sharp from 'sharp';

sharp.concurrency(1);
sharp.cache(false);

export const PHOTO_MAX_DIMENSION = 1600;
export const PHOTO_MAX_MEGAPIXELS = 64;
const MAX_INPUT_PIXELS = PHOTO_MAX_MEGAPIXELS * 1_000_000;
const JPEG_QUALITY = 80;

export class InvalidImageError extends Error {
  status = 400;
  code = 'INVALID_IMAGE';

  constructor() {
    super('El archivo no es una imagen JPEG, PNG o WebP válida');
    this.name = 'InvalidImageError';
  }
}

export class PhotoTooManyPixelsError extends Error {
  status = 413;
  code = 'PHOTO_TOO_MANY_PIXELS';

  constructor() {
    super(
      `La foto pasa de ${PHOTO_MAX_MEGAPIXELS} megapíxeles; redúzcala antes de enviarla`,
    );
    this.name = 'PhotoTooManyPixelsError';
  }
}

const IMAGE_FAULT =
  /input|unsupported image|premature|corrupt|truncated|jpeg|png|webp|spng|unable to parse|bad (seek|huffman|header)/i;

export function isImageFault(err: unknown): boolean {
  if (!(err instanceof Error) || err instanceof RangeError) return false;
  if (/memory|cannot find module/i.test(err.message)) return false;
  return IMAGE_FAULT.test(err.message);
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
  const { width = 0, height = 0 } = await sharp(input, {
    limitInputPixels: false,
  })
    .metadata()
    .catch((err: unknown) => {
      throw isImageFault(err) ? new InvalidImageError() : err;
    });
  if (width * height > MAX_INPUT_PIXELS) throw new PhotoTooManyPixelsError();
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
  } catch (err) {
    if (isImageFault(err)) throw new InvalidImageError();
    throw err;
  }
}
