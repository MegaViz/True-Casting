/**
 * Storage facade: maps logical buckets to physical ones and builds public URLs.
 *  - PUBLIC_MEDIA  → B2_BUCKET_PUBLIC (served through Cloudflare, unguessable keys)
 *  - PRIVATE_DOCS  → B2_BUCKET_PRIVATE under docs/ (KYC, verification, invoices)
 *  - PRIVATE_MEDIA → B2_BUCKET_PRIVATE under media/ (auditions, minors' media, exports)
 */
import { Inject, Injectable } from "@nestjs/common";
import type { MediaBucket } from "@prisma/client";
import { envConfig } from "../../config/env.validation";
import {
  STORAGE_ADAPTER,
  type StorageAdapter,
  type UploadedPart,
} from "./storage.interface";

const PREFIX: Record<MediaBucket, string> = {
  PUBLIC_MEDIA: "pub/",
  PRIVATE_DOCS: "docs/",
  PRIVATE_MEDIA: "media/",
};

@Injectable()
export class StorageService {
  constructor(@Inject(STORAGE_ADAPTER) readonly adapter: StorageAdapter) {}

  physicalBucket(bucket: MediaBucket): string {
    const name =
      bucket === "PUBLIC_MEDIA"
        ? envConfig.B2_BUCKET_PUBLIC
        : envConfig.B2_BUCKET_PRIVATE;
    return name ?? (bucket === "PUBLIC_MEDIA" ? "tc-public" : "tc-private");
  }

  /** Object keys always start with the logical prefix of their bucket. */
  objectKey(bucket: MediaBucket, path: string): string {
    return `${PREFIX[bucket]}${path}`;
  }

  publicUrl(objectKey: string): string {
    const base =
      envConfig.MEDIA_PUBLIC_BASE_URL ??
      `https://media.invalid/${this.physicalBucket("PUBLIC_MEDIA")}`;
    return `${base}/${objectKey.split("/").map(encodeURIComponent).join("/")}`;
  }

  presignPut(
    bucket: MediaBucket,
    key: string,
    contentType: string,
    ttlSeconds: number,
  ) {
    return this.adapter.presignPut(
      this.physicalBucket(bucket),
      key,
      contentType,
      ttlSeconds,
    );
  }

  createMultipart(bucket: MediaBucket, key: string, contentType: string) {
    return this.adapter.createMultipart(
      this.physicalBucket(bucket),
      key,
      contentType,
    );
  }

  presignParts(
    bucket: MediaBucket,
    key: string,
    uploadId: string,
    partNumbers: number[],
    ttlSeconds: number,
  ) {
    return Promise.all(
      partNumbers.map(async (partNumber) => ({
        partNumber,
        url: await this.adapter.presignPart(
          this.physicalBucket(bucket),
          key,
          uploadId,
          partNumber,
          ttlSeconds,
        ),
      })),
    );
  }

  completeMultipart(
    bucket: MediaBucket,
    key: string,
    uploadId: string,
    parts: UploadedPart[],
  ) {
    return this.adapter.completeMultipart(
      this.physicalBucket(bucket),
      key,
      uploadId,
      parts,
    );
  }

  abortMultipart(bucket: MediaBucket, key: string, uploadId: string) {
    return this.adapter.abortMultipart(
      this.physicalBucket(bucket),
      key,
      uploadId,
    );
  }

  head(bucket: MediaBucket, key: string) {
    return this.adapter.head(this.physicalBucket(bucket), key);
  }

  presignGet(
    bucket: MediaBucket,
    key: string,
    ttlSeconds: number,
    downloadName?: string,
  ) {
    return this.adapter.presignGet(
      this.physicalBucket(bucket),
      key,
      ttlSeconds,
      downloadName,
    );
  }

  getObject(bucket: MediaBucket, key: string, maxBytes?: number) {
    return this.adapter.getObject(this.physicalBucket(bucket), key, maxBytes);
  }

  downloadToFile(bucket: MediaBucket, key: string, filePath: string) {
    return this.adapter.downloadToFile(
      this.physicalBucket(bucket),
      key,
      filePath,
    );
  }

  /**
   * Object keys are random per upload, so a key's content never changes:
   * stored objects are immutable for caches (`private` outside the public bucket).
   */
  putObject(
    bucket: MediaBucket,
    key: string,
    body: Buffer,
    contentType: string,
  ) {
    return this.adapter.putObject(
      this.physicalBucket(bucket),
      key,
      body,
      contentType,
      `${bucket === "PUBLIC_MEDIA" ? "public" : "private"}, max-age=31536000, immutable`,
    );
  }

  putFile(
    bucket: MediaBucket,
    key: string,
    filePath: string,
    contentType: string,
  ) {
    return this.adapter.putFile(
      this.physicalBucket(bucket),
      key,
      filePath,
      contentType,
      `${bucket === "PUBLIC_MEDIA" ? "public" : "private"}, max-age=31536000, immutable`,
    );
  }

  deleteObject(bucket: MediaBucket, key: string) {
    return this.adapter.deleteObject(this.physicalBucket(bucket), key);
  }
}
