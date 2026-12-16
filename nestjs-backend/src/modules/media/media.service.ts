/**
 * Media uploads (presigned single PUT or resumable multipart), completion
 * with a real-size check, viewing URLs and the internal API other modules use
 * to attach media they do not own the table of.
 */
import crypto from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { MediaAsset, MediaKind, MediaStatus } from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { envConfig } from "../../config/env.validation";
import { DomainError } from "../../core/errors/domain-error";
import { OutboxWriter } from "../../core/events/outbox.writer";
import {
  PrismaService,
  runInTransaction,
  type Tx,
} from "../../core/prisma/prisma.service";
import { StorageService } from "../../core/storage/storage.service";
import type { CompleteUploadDto, CreateUploadDto } from "./dto/media.dto";
import {
  bucketFor,
  canUpload,
  EXTENSIONS,
  MEDIA_POLICIES,
  MULTIPART_THRESHOLD,
  PART_SIZE,
  PRIVATE_VIEW_TTL_SECONDS,
  UPLOAD_URL_TTL_SECONDS,
} from "./media.policy";

export interface MediaView {
  id: string;
  kind: MediaKind;
  status: MediaStatus;
  mime: string;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  url: string | null;
  expiresAt: string | null;
  variants: Record<string, string>;
  posterUrl: string | null;
}

@Injectable()
export class MediaService {
  constructor(
    private readonly db: PrismaService,
    private readonly storage: StorageService,
    private readonly outbox: OutboxWriter,
  ) {}

  async createUpload(user: AuthUser, input: CreateUploadDto) {
    const policy = MEDIA_POLICIES[input.kind];
    if (!canUpload(input.kind, user))
      throw new DomainError("MEDIA_KIND_NOT_ALLOWED");
    if (!policy.mime.includes(input.mime)) {
      throw new DomainError("MEDIA_MIME_NOT_ALLOWED", { allowed: policy.mime });
    }
    if (input.sizeBytes > policy.maxBytes)
      throw new DomainError("MEDIA_TOO_LARGE", { maxBytes: policy.maxBytes });

    const bucket = bucketFor(input.kind, user.isMinor);
    const ext = EXTENSIONS[input.mime] ?? "bin";
    const objectKey = this.storage.objectKey(
      bucket,
      `${input.kind.toLowerCase()}/${crypto.randomBytes(12).toString("hex")}/${crypto.randomUUID()}.${ext}`,
    );
    const multipart = input.sizeBytes > MULTIPART_THRESHOLD;
    const uploadId = multipart
      ? await this.storage.createMultipart(bucket, objectKey, input.mime)
      : undefined;

    const media = await this.db.mediaAsset.create({
      data: {
        ownerMemberId: user.id,
        bucket,
        objectKey,
        kind: input.kind,
        mime: input.mime,
        sizeBytes: BigInt(input.sizeBytes),
        fileName: input.fileName ?? null,
        sha256: input.sha256 ?? null,
        multipartUploadId: uploadId ?? null,
        partSize: multipart ? PART_SIZE : null,
      },
    });
    const expiresAt = new Date(
      Date.now() + UPLOAD_URL_TTL_SECONDS * 1000,
    ).toISOString();

    if (!uploadId) {
      return {
        mediaId: media.id,
        expiresAt,
        upload: {
          method: "PUT" as const,
          url: await this.storage.presignPut(
            bucket,
            objectKey,
            input.mime,
            UPLOAD_URL_TTL_SECONDS,
          ),
          headers: { "Content-Type": input.mime },
        },
      };
    }
    const partCount = Math.ceil(input.sizeBytes / PART_SIZE);
    const partNumbers = Array.from({ length: partCount }, (_v, i) => i + 1);
    return {
      mediaId: media.id,
      expiresAt,
      upload: {
        method: "MULTIPART" as const,
        uploadId,
        partSize: PART_SIZE,
        parts: await this.storage.presignParts(
          bucket,
          objectKey,
          uploadId,
          partNumbers,
          UPLOAD_URL_TTL_SECONDS,
        ),
      },
    };
  }

  private async ownedPending(
    user: AuthUser,
    mediaId: string,
  ): Promise<MediaAsset> {
    const media = await this.db.mediaAsset.findFirst({
      where: { id: mediaId, ownerMemberId: user.id, deletedAt: null },
    });
    if (!media) throw new DomainError("MEDIA_NOT_FOUND");
    if (media.status !== "PENDING_UPLOAD")
      throw new DomainError("MEDIA_INVALID_STATE", { status: media.status });
    return media;
  }

  /** Re-issues part URLs (resume / retry of a multipart upload). */
  async reissueParts(user: AuthUser, mediaId: string, partNumbers: number[]) {
    const media = await this.ownedPending(user, mediaId);
    if (!media.multipartUploadId || !media.partSize)
      throw new DomainError("MEDIA_INVALID_STATE");
    const max = Math.ceil(Number(media.sizeBytes) / media.partSize);
    if (partNumbers.some((n) => n > max))
      throw new DomainError("VALIDATION_ERROR", {
        partNumbers: `Parts are 1..${max}`,
      });
    return {
      mediaId,
      expiresAt: new Date(
        Date.now() + UPLOAD_URL_TTL_SECONDS * 1000,
      ).toISOString(),
      parts: await this.storage.presignParts(
        media.bucket,
        media.objectKey,
        media.multipartUploadId,
        [...new Set(partNumbers)],
        UPLOAD_URL_TTL_SECONDS,
      ),
    };
  }

  /**
   * Finishes the upload: completes multipart, checks the real object size
   * with HEAD, then queues processing. Oversized objects are deleted.
   */
  async complete(user: AuthUser, mediaId: string, input: CompleteUploadDto) {
    const media = await this.ownedPending(user, mediaId);
    if (media.multipartUploadId) {
      if (!input.parts?.length)
        throw new DomainError("VALIDATION_ERROR", {
          parts: "Parts are required for multipart uploads",
        });
      try {
        await this.storage.completeMultipart(
          media.bucket,
          media.objectKey,
          media.multipartUploadId,
          input.parts,
        );
      } catch {
        throw new DomainError("MEDIA_UPLOAD_INCOMPLETE");
      }
    }
    const head = await this.storage.head(media.bucket, media.objectKey);
    if (!head) throw new DomainError("MEDIA_UPLOAD_INCOMPLETE");

    const policy = MEDIA_POLICIES[media.kind];
    if (head.sizeBytes > policy.maxBytes || head.sizeBytes <= 0) {
      await this.storage
        .deleteObject(media.bucket, media.objectKey)
        .catch(() => undefined);
      await this.db.mediaAsset.update({
        where: { id: media.id },
        data: { status: "FAILED", failureReason: "size_limit" },
      });
      throw new DomainError("MEDIA_TOO_LARGE", { maxBytes: policy.maxBytes });
    }

    const updated = await runInTransaction(async (tx) => {
      const claimed = await tx.mediaAsset.updateMany({
        where: { id: media.id, status: "PENDING_UPLOAD" },
        data: {
          status: "UPLOADED",
          sizeBytes: BigInt(head.sizeBytes),
          uploadedAt: new Date(),
          multipartUploadId: null,
        },
      });
      if (claimed.count !== 1) throw new DomainError("MEDIA_INVALID_STATE");
      await this.outbox.add(tx, {
        type: "media.uploaded",
        aggregateType: "media",
        aggregateId: media.id,
        payload: { mediaId: media.id },
      });
      return tx.mediaAsset.findUniqueOrThrow({ where: { id: media.id } });
    });
    return this.view(updated);
  }

  /** Owner, or anyone for public-bucket media. Staff use /admin/media/:id/view (audited). */
  async get(user: AuthUser, mediaId: string): Promise<MediaView> {
    const media = await this.db.mediaAsset.findFirst({
      where: { id: mediaId, deletedAt: null },
    });
    const allowed =
      media &&
      (media.ownerMemberId === user.id ||
        (media.bucket === "PUBLIC_MEDIA" && media.status === "READY"));
    if (!media || !allowed) throw new DomainError("MEDIA_NOT_FOUND");
    return this.view(media);
  }

  /** URLs for a row: CDN for public media, short presigned GETs for private. */
  async view(
    media: MediaAsset,
    ttlSeconds = PRIVATE_VIEW_TTL_SECONDS,
  ): Promise<MediaView> {
    const ready =
      media.status === "READY" ||
      media.status === "UPLOADED" ||
      media.status === "PROCESSING";
    const variantKeys = (media.variants ?? {}) as Record<string, string>;
    const usePublicCdn =
      media.bucket === "PUBLIC_MEDIA" &&
      Boolean(envConfig.MEDIA_PUBLIC_BASE_URL);
    const sign = async (key: string) =>
      usePublicCdn
        ? this.storage.publicUrl(key)
        : this.storage.presignGet(media.bucket, key, ttlSeconds);
    const variants: Record<string, string> = {};
    for (const [name, key] of Object.entries(variantKeys)) {
      if (name !== "poster") variants[name] = await sign(key);
    }
    return {
      id: media.id,
      kind: media.kind,
      status: media.status,
      mime: media.mime,
      width: media.width,
      height: media.height,
      durationMs: media.durationMs,
      url: ready ? await sign(media.objectKey) : null,
      expiresAt:
        ready && !usePublicCdn
          ? new Date(Date.now() + ttlSeconds * 1000).toISOString()
          : null,
      variants,
      posterUrl: variantKeys.poster ? await sign(variantKeys.poster) : null,
    };
  }

  async viewsByIds(
    ids: string[],
    ttlSeconds?: number,
    kinds?: MediaKind[],
  ): Promise<Map<string, MediaView>> {
    const unique = [...new Set(ids.filter(Boolean))];
    if (unique.length === 0) return new Map();
    const rows = await this.db.mediaAsset.findMany({
      where: {
        id: { in: unique },
        deletedAt: null,
        ...(kinds ? { kind: { in: kinds } } : {}),
      },
    });
    const views = await Promise.all(
      rows.map((row) => this.view(row, ttlSeconds)),
    );
    return new Map(views.map((view) => [view.id, view]));
  }

  /**
   * For other modules attaching media: the asset must belong to the member,
   * be of an allowed kind and (unless `allowProcessing`) be READY.
   */
  async assertUsable(
    ownerMemberId: string | string[],
    mediaIds: string[],
    kinds: MediaKind[],
    options: { allowProcessing?: boolean; tx?: Tx } = {},
  ): Promise<MediaAsset[]> {
    const unique = [...new Set(mediaIds)];
    if (unique.length === 0) return [];
    const client = options.tx ?? this.db;
    const rows = await client.mediaAsset.findMany({
      where: {
        id: { in: unique },
        ownerMemberId:
          typeof ownerMemberId === "string"
            ? ownerMemberId
            : { in: ownerMemberId },
        deletedAt: null,
      },
    });
    const okStatuses: MediaStatus[] = options.allowProcessing
      ? ["READY", "UPLOADED", "PROCESSING"]
      : ["READY"];
    const bad = unique.filter((id) => {
      const row = rows.find((r) => r.id === id);
      return (
        !row || !kinds.includes(row.kind) || !okStatuses.includes(row.status)
      );
    });
    if (bad.length > 0) {
      throw new DomainError("MEDIA_NOT_READY", {
        mediaIds: bad,
        expectedKinds: kinds,
      });
    }
    return unique.map((id) => rows.find((r) => r.id === id) as MediaAsset);
  }

  /** Deletes stored objects and marks rows deleted (account deletion, retention). */
  async purge(mediaIds: string[]): Promise<number> {
    const rows = await this.db.mediaAsset.findMany({
      where: { id: { in: mediaIds }, deletedAt: null },
    });
    for (const row of rows) {
      const keys = [
        row.objectKey,
        ...Object.values((row.variants ?? {}) as Record<string, string>),
      ];
      for (const key of keys)
        await this.storage.deleteObject(row.bucket, key).catch(() => undefined);
      if (row.multipartUploadId) {
        await this.storage
          .abortMultipart(row.bucket, row.objectKey, row.multipartUploadId)
          .catch(() => undefined);
      }
    }
    const result = await this.db.mediaAsset.updateMany({
      where: { id: { in: rows.map((r) => r.id) } },
      data: { status: "DELETED", deletedAt: new Date() },
    });
    return result.count;
  }

  /** Server-generated files (invoices, exports) stored as media rows. */
  async storeSystemFile(input: {
    ownerMemberId: string;
    kind: "INVOICE_PDF" | "DATA_EXPORT";
    mime: string;
    body: Buffer;
    fileName: string;
  }) {
    const bucket = MEDIA_POLICIES[input.kind].bucket;
    const objectKey = this.storage.objectKey(
      bucket,
      `${input.kind.toLowerCase()}/${crypto.randomUUID()}.${EXTENSIONS[input.mime] ?? "bin"}`,
    );
    await this.storage.putObject(bucket, objectKey, input.body, input.mime);
    return this.db.mediaAsset.create({
      data: {
        ownerMemberId: input.ownerMemberId,
        bucket,
        objectKey,
        kind: input.kind,
        mime: input.mime,
        sizeBytes: BigInt(input.body.length),
        fileName: input.fileName,
        status: "READY",
        uploadedAt: new Date(),
      },
    });
  }

  /** Bytes of a server-generated file (invoice PDFs for email attachments). */
  async readSystemFile(mediaId: string): Promise<Buffer | null> {
    const media = await this.db.mediaAsset.findFirst({
      where: {
        id: mediaId,
        deletedAt: null,
        status: "READY",
        kind: { in: ["INVOICE_PDF", "DATA_EXPORT"] },
      },
    });
    return media ? this.storage.getObject(media.bucket, media.objectKey) : null;
  }

  async downloadUrl(
    mediaId: string,
    ttlSeconds: number,
  ): Promise<string | null> {
    const media = await this.db.mediaAsset.findFirst({
      where: { id: mediaId, deletedAt: null, status: "READY" },
    });
    if (!media) return null;
    return media.bucket === "PUBLIC_MEDIA" && envConfig.MEDIA_PUBLIC_BASE_URL
      ? this.storage.publicUrl(media.objectKey)
      : this.storage.presignGet(
          media.bucket,
          media.objectKey,
          ttlSeconds,
          media.fileName ?? undefined,
        );
  }
}
