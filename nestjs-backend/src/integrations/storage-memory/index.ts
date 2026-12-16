/**
 * In-memory storage for automated tests (STORAGE_PROVIDER=memory). Presigned
 * URLs are `memory://` placeholders; tests upload with `putObject` /
 * `putPart` directly. Refused in production by env validation.
 */

import crypto from "node:crypto";
import fs from "node:fs/promises";
import type {
  ObjectHead,
  StorageAdapter,
  UploadedPart,
} from "../../core/storage/storage.interface";

interface StoredObject {
  body: Buffer;
  contentType: string;
}

export interface MemoryStorage extends StorageAdapter {
  putPart(uploadId: string, partNumber: number, body: Buffer): string;
  objects: Map<string, StoredObject>;
}

export function createMemoryStorage(): MemoryStorage {
  const objects = new Map<string, StoredObject>();
  const uploads = new Map<
    string,
    {
      bucket: string;
      key: string;
      contentType: string;
      parts: Map<number, Buffer>;
    }
  >();
  const id = (bucket: string, key: string) => `${bucket}/${key}`;
  const url = (bucket: string, key: string, extra = "") =>
    `memory://${bucket}/${encodeURIComponent(key)}${extra}`;

  return {
    provider: "memory",
    objects,
    presignPut: async (bucket, key) => url(bucket, key, "?op=put"),
    async createMultipart(bucket, key, contentType) {
      const uploadId = crypto.randomUUID();
      uploads.set(uploadId, { bucket, key, contentType, parts: new Map() });
      return uploadId;
    },
    presignPart: async (bucket, key, uploadId, partNumber) =>
      url(bucket, key, `?uploadId=${uploadId}&partNumber=${partNumber}`),
    putPart(uploadId, partNumber, body) {
      const upload = uploads.get(uploadId);
      if (!upload) throw new Error("NoSuchUpload");
      upload.parts.set(partNumber, body);
      return crypto.createHash("md5").update(body).digest("hex");
    },
    async completeMultipart(bucket, key, uploadId, parts: UploadedPart[]) {
      const upload = uploads.get(uploadId);
      if (!upload || upload.bucket !== bucket || upload.key !== key)
        throw new Error("NoSuchUpload");
      const ordered = [...parts].sort((a, b) => a.partNumber - b.partNumber);
      const buffers = ordered.map((part) => {
        const body = upload.parts.get(part.partNumber);
        if (!body) throw new Error(`InvalidPart ${part.partNumber}`);
        return body;
      });
      objects.set(id(bucket, key), {
        body: Buffer.concat(buffers),
        contentType: upload.contentType,
      });
      uploads.delete(uploadId);
    },
    async abortMultipart(_bucket, _key, uploadId) {
      uploads.delete(uploadId);
    },
    async head(bucket, key): Promise<ObjectHead | null> {
      const object = objects.get(id(bucket, key));
      return object
        ? { sizeBytes: object.body.length, contentType: object.contentType }
        : null;
    },
    presignGet: async (bucket, key) => url(bucket, key, "?op=get"),
    async getObject(bucket, key, maxBytes) {
      const object = objects.get(id(bucket, key));
      if (!object) throw new Error("NoSuchKey");
      return maxBytes ? object.body.subarray(0, maxBytes) : object.body;
    },
    async downloadToFile(bucket, key, filePath) {
      const object = objects.get(id(bucket, key));
      if (!object) throw new Error("NoSuchKey");
      await fs.writeFile(filePath, object.body);
    },
    async putObject(bucket, key, body, contentType) {
      objects.set(id(bucket, key), { body, contentType });
    },
    async putFile(bucket, key, filePath, contentType) {
      objects.set(id(bucket, key), {
        body: await fs.readFile(filePath),
        contentType,
      });
    },
    async deleteObject(bucket, key) {
      objects.delete(id(bucket, key));
    },
  };
}
