/**
 * Worker handlers for media:
 *  - media.process: magic-byte sniff; images are re-encoded without metadata
 *    (EXIF/GPS stripped, auto-rotated) with WebP variants 320/720/1280;
 *    videos are probed with ffprobe (duration/codec/dimensions), re-muxed
 *    without metadata (GPS, device, chapters) and get a poster frame.
 *    The sanitised bytes are written to a new server-only key and the
 *    presigned upload key is deleted, so a still-valid upload URL cannot swap
 *    content after checking. Ends READY or FAILED(reason) and pushes `media.status`.
 *  - media.sanitize-legacy (10 min): back-fills videos stored before metadata
 *    stripping (no ".clean." key); each ends sanitised or FAILED, so it drains.
 *  - media.orphans (daily): uploads never completed within 48 h are aborted.
 *  - audition.stale (hourly): audition uploads pending for 24 h are failed.
 */
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { Injectable, type OnModuleInit } from "@nestjs/common";
import type { MediaAsset } from "@prisma/client";
import sharp from "sharp";
import { envConfig } from "../../config/env.validation";
import { PrismaService } from "../../core/prisma/prisma.service";
import { JobRegistry } from "../../core/queue/job-registry";
import { RealtimeService } from "../../core/realtime/realtime.service";
import { StorageService } from "../../core/storage/storage.service";
import Logger from "../../shared/utils/logger.util";
import {
  EXTENSIONS,
  isImageMime,
  isVideoMime,
  MEDIA_POLICIES,
  sniffMatches,
  VARIANT_WIDTHS,
} from "./media.policy";
import { MediaService, type MediaView } from "./media.service";

const run = promisify(execFile);
const LOCAL_CLAIM_MS = 10 * 60_000;

interface ProbeResult {
  durationMs: number;
  width: number | null;
  height: number | null;
  codec: string | null;
}

/** Server-only key for the sanitised copy; the client's upload key is never served. */
const cleanKey = (media: MediaAsset, ext: string) =>
  `${media.objectKey}.clean.${media.updatedAt.getTime()}.${ext}`;

async function ffprobe(file: string): Promise<ProbeResult | null> {
  try {
    const { stdout } = await run(
      "ffprobe",
      [
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        file,
      ],
      {
        timeout: 60_000,
        maxBuffer: 4 * 1024 * 1024,
      },
    );
    const data = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: {
        codec_type?: string;
        codec_name?: string;
        width?: number;
        height?: number;
      }[];
    };
    const video = data.streams?.find((stream) => stream.codec_type === "video");
    if (!video)
      return { durationMs: 0, width: null, height: null, codec: null };
    return {
      durationMs: Math.round(Number(data.format?.duration ?? 0) * 1000),
      width: video.width ?? null,
      height: video.height ?? null,
      codec: video.codec_name ?? null,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

@Injectable()
export class MediaProcessor implements OnModuleInit {
  private readonly localProcessing = new Set<string>();

  constructor(
    private readonly db: PrismaService,
    private readonly storage: StorageService,
    private readonly media: MediaService,
    private readonly realtime: RealtimeService,
    private readonly registry: JobRegistry,
  ) {}

  onModuleInit(): void {
    this.registry.register("media.process", (data) =>
      this.process(String(data.mediaId)),
    );
    this.registry.register("media.orphans", () => this.cleanOrphans());
    this.registry.register("media.sanitize-legacy", () =>
      this.sanitiseLegacyVideos(),
    );
    this.registry.register("audition.stale", () => this.failStaleAuditions());
  }

  processInDevelopment({ id, status }: Pick<MediaView, "id" | "status">): void {
    if (
      envConfig.DEPLOY_ENV !== "development" ||
      (status !== "UPLOADED" && status !== "PROCESSING") ||
      this.localProcessing.has(id) ||
      this.localProcessing.size >= 2
    )
      return;

    this.localProcessing.add(id);
    void this.process(id)
      .catch((error) =>
        Logger.error("Local media processing failed", error, { mediaId: id }),
      )
      .finally(() => this.localProcessing.delete(id));
  }

  async process(mediaId: string): Promise<void> {
    // In development, the HTTP app and worker can both claim the same upload.
    // An abandoned claim can be picked up again after the processing lease.
    const [media] = await this.db.mediaAsset.updateManyAndReturn({
      where: {
        id: mediaId,
        deletedAt: null,
        OR: [
          { status: "UPLOADED" },
          {
            status: "PROCESSING",
            ...(envConfig.DEPLOY_ENV === "development"
              ? { updatedAt: { lt: new Date(Date.now() - LOCAL_CLAIM_MS) } }
              : {}),
          },
        ],
      },
      data: { status: "PROCESSING" },
    });
    if (!media) return;
    try {
      const video = isVideoMime(media.mime);
      const maxBytes = MEDIA_POLICIES[media.kind].maxBytes;
      const original = await this.storage.getObject(
        media.bucket,
        media.objectKey,
        video ? 64 : maxBytes + 1,
      );
      if (original.length > maxBytes)
        return await this.fail(media, "size_limit");
      if (!sniffMatches(media.mime, original.subarray(0, 64)))
        return await this.fail(media, "content_mismatch");
      if (isImageMime(media.mime)) await this.processImage(media, original);
      else if (video) await this.processVideo(media);
      else await this.seal(media, original);
    } catch (error) {
      Logger.error("Media processing failed", error, { mediaId });
      await this.fail(media, "processing_error");
    }
  }

  private async processImage(
    media: MediaAsset,
    original: Buffer,
  ): Promise<void> {
    let image: ReturnType<typeof sharp>;
    let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
    try {
      // Tolerate harmless trailing-byte / EXIF warnings on mobile camera JPEGs while still failing corrupt files.
      image = sharp(original, { failOn: "truncated" }).rotate();
      meta = await image.metadata();
    } catch {
      return this.fail(media, "unsupported_image");
    }
    // Re-encode so no EXIF/GPS survives (sharp drops metadata by default).
    const format =
      media.mime === "image/png"
        ? "png"
        : media.mime === "image/webp"
          ? "webp"
          : "jpeg";
    const sanitisedMime = format === "jpeg" ? "image/jpeg" : `image/${format}`;
    const objectKey = cleanKey(media, format === "jpeg" ? "jpg" : format);
    const sanitised = await image
      .clone()
      .toFormat(format, { quality: 88 })
      .toBuffer();
    const writes: Promise<{ error: unknown } | null>[] = [];
    const write = (key: string, body: Buffer, mime: string) => {
      writes.push(
        this.storage.putObject(media.bucket, key, body, mime).then(
          () => null,
          (error: unknown) => ({ error }),
        ),
      );
    };
    const variants: Record<string, string> = {};
    // Overlap storage writes while decoding only one image at a time.
    try {
      write(objectKey, sanitised, sanitisedMime);
      for (const width of VARIANT_WIDTHS) {
        const key = `${objectKey}.w${width}.webp`;
        const body = await image
          .clone()
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer();
        write(key, body, "image/webp");
        variants[`w${width}`] = key;
      }
    } finally {
      const failure = (await Promise.all(writes)).find(Boolean);
      if (failure) throw failure.error;
    }
    const oriented = (meta.orientation ?? 1) >= 5;
    await this.finish(media, {
      objectKey,
      variants,
      mime: sanitisedMime,
      sizeBytes: BigInt(sanitised.length),
      width: (oriented ? meta.height : meta.width) ?? null,
      height: (oriented ? meta.width : meta.height) ?? null,
    });
  }

  private async processVideo(media: MediaAsset): Promise<void> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "tc-media-"));
    const file = path.join(dir, "input");
    try {
      await this.storage.downloadToFile(media.bucket, media.objectKey, file);
      const probe = await ffprobe(file);
      if (!probe) {
        // ffprobe ships in the production worker image; tolerate its absence only locally.
        if (
          envConfig.DEPLOY_ENV === "production" ||
          envConfig.DEPLOY_ENV === "staging"
        ) {
          return await this.fail(media, "probe_unavailable");
        }
        Logger.warn("ffprobe not installed; video accepted without probing", {
          mediaId: media.id,
        });
        return await this.seal(media, await fs.readFile(file));
      }
      const limit = MEDIA_POLICIES[media.kind].maxDurationMs;
      if (!probe.codec) return await this.fail(media, "no_video_stream");
      if (limit && probe.durationMs > limit)
        return await this.fail(media, "too_long");

      // Stream copy (lossless, fast) drops location, device and chapter metadata.
      const clean = path.join(dir, "clean");
      const isMov = media.mime === "video/quicktime";
      await run(
        "ffmpeg",
        [
          "-v",
          "error",
          "-i",
          file,
          "-map",
          "0:v",
          "-map",
          "0:a?",
          "-c",
          "copy",
          "-map_metadata",
          "-1",
          "-map_metadata:s:v",
          "-1",
          "-map_metadata:s:a",
          "-1",
          "-map_chapters",
          "-1",
          "-movflags",
          "+faststart",
          "-f",
          isMov ? "mov" : "mp4",
          "-y",
          clean,
        ],
        { timeout: 300_000 },
      );
      const objectKey = cleanKey(media, isMov ? "mov" : "mp4");
      await this.storage.putFile(media.bucket, objectKey, clean, media.mime);

      const variants: Record<string, string> = {};
      const poster = path.join(dir, "poster.jpg");
      try {
        await run(
          "ffmpeg",
          [
            "-v",
            "error",
            "-ss",
            "1",
            "-i",
            clean,
            "-frames:v",
            "1",
            "-vf",
            "scale=720:-2",
            "-y",
            poster,
          ],
          { timeout: 60_000 },
        );
        const key = `${objectKey}.poster.jpg`;
        await this.storage.putObject(
          media.bucket,
          key,
          await fs.readFile(poster),
          "image/jpeg",
        );
        variants.poster = key;
      } catch (error) {
        Logger.warn("Poster frame extraction failed", {
          mediaId: media.id,
          message: (error as Error).message,
        });
      }
      await this.finish(media, {
        objectKey,
        variants,
        durationMs: probe.durationMs,
        width: probe.width,
        height: probe.height,
        sizeBytes: BigInt((await fs.stat(clean)).size),
      });
    } finally {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** Documents (PDF, JSON): copied unchanged to the server-only key. */
  private async seal(media: MediaAsset, original: Buffer): Promise<void> {
    const objectKey = cleanKey(media, EXTENSIONS[media.mime] ?? "bin");
    await this.storage.putObject(media.bucket, objectKey, original, media.mime);
    await this.finish(media, { objectKey });
  }

  private async finish(
    media: MediaAsset,
    data: {
      objectKey?: string;
      variants?: Record<string, string>;
      durationMs?: number;
      width?: number | null;
      height?: number | null;
      mime?: string;
      sizeBytes?: bigint;
    },
  ): Promise<void> {
    const [updated] = await this.db.mediaAsset.updateManyAndReturn({
      where: {
        id: media.id,
        status: media.status,
        updatedAt: media.updatedAt,
        deletedAt: null,
      },
      data: { ...data, status: "READY", failureReason: null },
    });
    if (!updated) return;
    // Only after the row points at the new key, so a retry can still read the upload.
    if (data.objectKey && data.objectKey !== media.objectKey)
      await this.storage
        .deleteObject(media.bucket, media.objectKey)
        .catch(() => undefined);
    try {
      this.realtime.emitToMember(
        media.ownerMemberId,
        "media.status",
        await this.media.view(updated),
      );
    } catch (error) {
      Logger.warn("Could not prepare media status event", {
        mediaId: media.id,
        message: (error as Error).message,
      });
    }
  }

  private async fail(media: MediaAsset, reason: string): Promise<void> {
    const failed = await this.db.mediaAsset.updateMany({
      where: {
        id: media.id,
        status: media.status,
        updatedAt: media.updatedAt,
        deletedAt: null,
      },
      data: { status: "FAILED", failureReason: reason },
    });
    if (failed.count === 0) return;
    await this.storage
      .deleteObject(media.bucket, media.objectKey)
      .catch(() => undefined);
    this.realtime.emitToMember(media.ownerMemberId, "media.status", {
      id: media.id,
      kind: media.kind,
      status: "FAILED",
      reason,
    });
  }

  private async sanitiseLegacyVideos(): Promise<void> {
    // A worker without ffmpeg must not fail (and delete) existing videos.
    try {
      await run("ffmpeg", ["-version"], { timeout: 10_000 });
      await run("ffprobe", ["-version"], { timeout: 10_000 });
    } catch {
      Logger.warn("ffmpeg/ffprobe unavailable; legacy video back-fill skipped");
      return;
    }
    const rows = await this.db.mediaAsset.findMany({
      where: {
        kind: { in: ["SAMPLE_REEL", "SHOWREEL", "AUDITION"] },
        status: "READY",
        deletedAt: null,
        NOT: { objectKey: { contains: ".clean." } },
      },
      orderBy: { createdAt: "asc" },
      take: 25,
    });
    for (const media of rows) {
      try {
        await this.processVideo(media);
      } catch (error) {
        Logger.error("Legacy video sanitising failed", error, {
          mediaId: media.id,
        });
        await this.fail(media, "processing_error");
      }
    }
  }

  private async cleanOrphans(): Promise<void> {
    const stale = await this.db.mediaAsset.findMany({
      where: {
        status: "PENDING_UPLOAD",
        createdAt: { lt: new Date(Date.now() - 48 * 3600_000) },
      },
      select: { id: true },
      take: 1000,
    });
    if (stale.length > 0) await this.media.purge(stale.map((m) => m.id));
  }

  private async failStaleAuditions(): Promise<void> {
    const stale = await this.db.mediaAsset.findMany({
      where: {
        kind: "AUDITION",
        status: "PENDING_UPLOAD",
        createdAt: { lt: new Date(Date.now() - 24 * 3600_000) },
      },
      take: 500,
    });
    for (const media of stale) {
      if (media.multipartUploadId) {
        await this.storage
          .abortMultipart(
            media.bucket,
            media.objectKey,
            media.multipartUploadId,
          )
          .catch(() => undefined);
      }
      await this.db.mediaAsset.updateMany({
        where: { id: media.id, status: "PENDING_UPLOAD" },
        data: {
          status: "FAILED",
          failureReason: "upload_timeout",
          multipartUploadId: null,
        },
      });
      this.realtime.emitToMember(media.ownerMemberId, "media.status", {
        id: media.id,
        kind: media.kind,
        status: "FAILED",
        reason: "upload_timeout",
      });
    }
  }
}
