import { describe, it, expect } from 'vitest';
import { isImageFault } from '../src/lib/photoImage';

describe('isImageFault', () => {
  it('los errores de la imagen son del archivo', () => {
    for (const message of [
      'Input buffer contains unsupported image format',
      'VipsJpeg: Premature end of input file',
      'Input file is missing or of an unsupported image format',
      'pngload_buffer: libspng read error',
      'webpload_buffer: unable to parse image',
    ]) {
      expect(isImageFault(new Error(message))).toBe(true);
    }
  });

  it('memoria y otros fallos no son del archivo', () => {
    for (const error of [
      new Error('vips_image_new_temp_file: out of memory'),
      new Error('Cannot find module @img/sharp-linux-arm64'),
      new RangeError('Array buffer allocation failed'),
      'texto',
    ]) {
      expect(isImageFault(error)).toBe(false);
    }
  });
});
