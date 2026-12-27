import { describe, it, expect } from 'vitest';
import { parseEnv } from '../src/lib/env';

const S3 = {
  S3_ENDPOINT: 'https://ns.compat.objectstorage.sa-bogota-1.oraclecloud.com',
  S3_REGION: 'sa-bogota-1',
  S3_BUCKET: 'destrabe-fotos',
  S3_ACCESS_KEY_ID: 'llave',
  S3_SECRET_ACCESS_KEY: 'secreto',
};

describe('parseEnv — bucket de fotos', () => {
  it('sin variables S3 no hay bucket', () => {
    expect(parseEnv({ NODE_ENV: 'test' }).PHOTO_BUCKET).toBeNull();
  });

  it('las variables en blanco cuentan como ausentes', () => {
    const blank = Object.fromEntries(
      Object.keys(S3).map((name) => [name, '  ']),
    );
    expect(parseEnv({ NODE_ENV: 'test', ...blank }).PHOTO_BUCKET).toBeNull();
  });

  it('con las cinco, arma la configuración del bucket', () => {
    expect(parseEnv({ NODE_ENV: 'test', ...S3 }).PHOTO_BUCKET).toEqual({
      endpoint: S3.S3_ENDPOINT,
      region: S3.S3_REGION,
      bucket: S3.S3_BUCKET,
      accessKeyId: S3.S3_ACCESS_KEY_ID,
      secretAccessKey: S3.S3_SECRET_ACCESS_KEY,
    });
  });

  it('con algunas, falla y nombra las que faltan', () => {
    const { S3_BUCKET: _b, S3_SECRET_ACCESS_KEY: _s, ...partial } = S3;
    expect(() => parseEnv({ NODE_ENV: 'test', ...partial })).toThrow(
      /S3_BUCKET, S3_SECRET_ACCESS_KEY/,
    );
  });

  it('el límite de subidas por hora vale 20 por defecto', () => {
    expect(parseEnv({ NODE_ENV: 'test' }).PHOTO_UPLOADS_PER_HOUR).toBe(20);
    expect(
      parseEnv({ NODE_ENV: 'test', PHOTO_UPLOADS_PER_HOUR: '5' })
        .PHOTO_UPLOADS_PER_HOUR,
    ).toBe(5);
  });
});
