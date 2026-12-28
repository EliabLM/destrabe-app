import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import type { PhotoBucketConfig } from './env';

export class PhotoStorageError extends Error {
  status = 503;
  code = 'PHOTO_STORAGE_UNAVAILABLE';

  constructor(cause: unknown) {
    super('Photo storage is unavailable', { cause });
    this.name = 'PhotoStorageError';
  }
}

export const SERVICE_PHOTO_PREFIX = 'service-photos/';
export const OPERATOR_PHOTO_PREFIX = 'operator-photos/';

export interface StoredPhoto {
  key: string;
  lastModified: Date;
}

export interface PhotoStorage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
  list(prefix: string): Promise<StoredPhoto[]>;
}

const isNotFound = (error: unknown) =>
  error instanceof S3ServiceException &&
  (error.name === 'NoSuchKey' ||
    error.name === 'NotFound' ||
    error.$metadata.httpStatusCode === 404);

const CONNECTION_TIMEOUT_MS = 3_000;
const OPERATION_TIMEOUT_MS = 20_000;

export interface PhotoStorageOptions {
  timeoutMs?: number;
}

async function guarded<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw new PhotoStorageError(error);
  }
}

export class S3PhotoStorage implements PhotoStorage {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly timeoutMs: number;

  constructor(config: PhotoBucketConfig, options: PhotoStorageOptions = {}) {
    this.bucket = config.bucket;
    this.timeoutMs = options.timeoutMs ?? OPERATION_TIMEOUT_MS;
    this.client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      forcePathStyle: true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
      maxAttempts: 2,
      requestHandler: {
        connectionTimeout: Math.min(CONNECTION_TIMEOUT_MS, this.timeoutMs),
        requestTimeout: this.timeoutMs,
        throwOnRequestTimeout: true,
      },
    });
  }

  private limit() {
    return { abortSignal: AbortSignal.timeout(this.timeoutMs) };
  }

  put(key: string, data: Buffer, contentType: string): Promise<void> {
    return guarded(async () => {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: data,
          ContentType: contentType,
          ContentLength: data.length,
        }),
        this.limit(),
      );
    });
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      const object = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
        this.limit(),
      );
      if (!object.Body) return null;
      return Buffer.from(await object.Body.transformToByteArray());
    } catch (error) {
      if (isNotFound(error)) return null;
      throw new PhotoStorageError(error);
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
        this.limit(),
      );
    } catch (error) {
      if (isNotFound(error)) return;
      throw new PhotoStorageError(error);
    }
  }

  list(prefix: string): Promise<StoredPhoto[]> {
    return guarded(async () => {
      const found: StoredPhoto[] = [];
      let token: string | undefined;
      do {
        const page = await this.client.send(
          new ListObjectsV2Command({
            Bucket: this.bucket,
            Prefix: prefix,
            ContinuationToken: token,
          }),
          this.limit(),
        );
        for (const object of page.Contents ?? []) {
          if (object.Key && object.LastModified) {
            found.push({ key: object.Key, lastModified: object.LastModified });
          }
        }
        token = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (token);
      return found;
    });
  }
}

export function photoStorageFromEnv(
  config: PhotoBucketConfig | null,
): PhotoStorage | null {
  return config ? new S3PhotoStorage(config) : null;
}
