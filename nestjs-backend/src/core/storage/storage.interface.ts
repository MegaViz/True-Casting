/**
 * Object storage contract. Business code depends on StorageService only; the
 * adapter (Backblaze B2 via the S3 API, or the in-memory test adapter) is
 * chosen by STORAGE_PROVIDER.
 */
export interface UploadedPart {
  partNumber: number;
  etag: string;
}

export interface ObjectHead {
  sizeBytes: number;
  contentType?: string;
}

export interface StorageAdapter {
  readonly provider: string;
  presignPut(
    bucket: string,
    key: string,
    contentType: string,
    ttlSeconds: number,
  ): Promise<string>;
  createMultipart(
    bucket: string,
    key: string,
    contentType: string,
  ): Promise<string>;
  presignPart(
    bucket: string,
    key: string,
    uploadId: string,
    partNumber: number,
    ttlSeconds: number,
  ): Promise<string>;
  completeMultipart(
    bucket: string,
    key: string,
    uploadId: string,
    parts: UploadedPart[],
  ): Promise<void>;
  abortMultipart(bucket: string, key: string, uploadId: string): Promise<void>;
  head(bucket: string, key: string): Promise<ObjectHead | null>;
  presignGet(
    bucket: string,
    key: string,
    ttlSeconds: number,
    downloadName?: string,
  ): Promise<string>;
  /** Reads the first `maxBytes` (magic-byte sniffing) or the whole object. */
  getObject(bucket: string, key: string, maxBytes?: number): Promise<Buffer>;
  downloadToFile(bucket: string, key: string, filePath: string): Promise<void>;
  putObject(
    bucket: string,
    key: string,
    body: Buffer,
    contentType: string,
    cacheControl?: string,
  ): Promise<void>;
  /** Uploads a local file without loading it into memory (large videos). */
  putFile(
    bucket: string,
    key: string,
    filePath: string,
    contentType: string,
    cacheControl?: string,
  ): Promise<void>;
  deleteObject(bucket: string, key: string): Promise<void>;
}

export const STORAGE_ADAPTER = Symbol("STORAGE_ADAPTER");
