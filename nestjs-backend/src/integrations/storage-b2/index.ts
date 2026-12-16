/**
 * Backblaze B2 storage through its S3-compatible API (path-style addressing).
 * Bucket CORS and lifecycle rules: docs/runbooks/b2-setup.md.
 */
import fs from "node:fs";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type {
  ObjectHead,
  StorageAdapter,
  UploadedPart,
} from "../../core/storage/storage.interface";

export interface B2Config {
  endpoint: string;
  region: string;
  keyId: string;
  applicationKey: string;
}

/**
 * Presigned GET URLs are signed at the start of a 5-minute window, so the same
 * object gets the same URL for the whole window and image caches (next/image,
 * expo-image, browser) keep hitting. Short-lived URLs (document review) are
 * signed exactly, without the window.
 */
const SIGN_WINDOW_SECONDS = 300;

const safeFileName = (name: string) =>
  name.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);

export function createB2Storage(config: B2Config): StorageAdapter {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.keyId,
      secretAccessKey: config.applicationKey,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    requestHandler: { connectionTimeout: 5_000, socketTimeout: 15_000 },
  });

  return {
    provider: "b2",
    presignPut: (bucket, key, contentType, ttlSeconds) =>
      getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          ContentType: contentType,
        }),
        {
          expiresIn: ttlSeconds,
        },
      ),

    async createMultipart(bucket, key, contentType) {
      const out = await client.send(
        new CreateMultipartUploadCommand({
          Bucket: bucket,
          Key: key,
          ContentType: contentType,
        }),
      );
      if (!out.UploadId) throw new Error("B2 did not return an upload id");
      return out.UploadId;
    },

    presignPart: (bucket, key, uploadId, partNumber, ttlSeconds) =>
      getSignedUrl(
        client,
        new UploadPartCommand({
          Bucket: bucket,
          Key: key,
          UploadId: uploadId,
          PartNumber: partNumber,
        }),
        { expiresIn: ttlSeconds },
      ),

    async completeMultipart(bucket, key, uploadId, parts: UploadedPart[]) {
      await client.send(
        new CompleteMultipartUploadCommand({
          Bucket: bucket,
          Key: key,
          UploadId: uploadId,
          MultipartUpload: {
            Parts: [...parts]
              .sort((a, b) => a.partNumber - b.partNumber)
              .map((part) => ({
                PartNumber: part.partNumber,
                ETag: part.etag,
              })),
          },
        }),
      );
    },

    async abortMultipart(bucket, key, uploadId) {
      await client.send(
        new AbortMultipartUploadCommand({
          Bucket: bucket,
          Key: key,
          UploadId: uploadId,
        }),
      );
    },

    async head(bucket, key): Promise<ObjectHead | null> {
      try {
        const out = await client.send(
          new HeadObjectCommand({ Bucket: bucket, Key: key }),
        );
        return {
          sizeBytes: Number(out.ContentLength ?? 0),
          contentType: out.ContentType,
        };
      } catch (error) {
        const status = (error as { $metadata?: { httpStatusCode?: number } })
          .$metadata?.httpStatusCode;
        if (status === 404 || (error as Error).name === "NotFound") return null;
        throw error;
      }
    },

    presignGet: (bucket, key, ttlSeconds, downloadName) => {
      const windowed = ttlSeconds >= SIGN_WINDOW_SECONDS;
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
          ...(downloadName
            ? {
                ResponseContentDisposition: `attachment; filename="${safeFileName(downloadName)}"`,
              }
            : {}),
        }),
        windowed
          ? {
              // Expiry counts from signingDate, so add the window to keep `ttlSeconds` guaranteed.
              expiresIn: ttlSeconds + SIGN_WINDOW_SECONDS,
              signingDate: new Date(
                Math.floor(Date.now() / (SIGN_WINDOW_SECONDS * 1000)) *
                  SIGN_WINDOW_SECONDS *
                  1000,
              ),
            }
          : { expiresIn: ttlSeconds },
      );
    },

    async getObject(bucket, key, maxBytes) {
      const out = await client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
          ...(maxBytes ? { Range: `bytes=0-${maxBytes - 1}` } : {}),
        }),
      );
      const bytes = await out.Body?.transformToByteArray();
      return Buffer.from(bytes ?? []);
    },

    async downloadToFile(bucket, key, filePath) {
      const out = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
      );
      if (!out.Body) throw new Error("Empty object body");
      await pipeline(out.Body as Readable, fs.createWriteStream(filePath));
    },

    async putObject(bucket, key, body, contentType, cacheControl) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          ...(cacheControl ? { CacheControl: cacheControl } : {}),
        }),
      );
    },

    async putFile(bucket, key, filePath, contentType, cacheControl) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: fs.createReadStream(filePath),
          ContentLength: (await fs.promises.stat(filePath)).size,
          ContentType: contentType,
          ...(cacheControl ? { CacheControl: cacheControl } : {}),
        }),
      );
    },

    async deleteObject(bucket, key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    },
  };
}
