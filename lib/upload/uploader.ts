/**
 * Direct-to-storage uploads (docs/API.md "Uploads"): the browser asks the API
 * for presigned URLs and sends bytes straight to B2, never through Vercel or
 * the API. Files above 8 MB use multipart (3 parts in parallel, 3 retries per
 * part, fresh URLs for retries), then `complete` and wait for processing.
 */
import { api, seg } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type {
  MediaKind,
  MediaLimit,
  MediaView,
  UploadInit,
} from "@/lib/api/types";

export type UploadPhase =
  | "validating"
  | "uploading"
  | "finishing"
  | "processing"
  | "ready"
  | "failed";

export interface UploadProgress {
  phase: UploadPhase;
  loaded: number;
  total: number;
}

export interface UploadOptions {
  kind: MediaKind;
  limit?: MediaLimit;
  signal?: AbortSignal;
  onProgress?: (progress: UploadProgress) => void;
  /** Resolve once the asset is READY (default) or right after `complete`. */
  waitForReady?: boolean;
}

const PARALLEL_PARTS = 3;
const PART_RETRIES = 3;
const READY_TIMEOUT_MS = 3 * 60_000;

export class UploadError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = "UploadError";
  }
}

/** Client-side mirror of the API media policy (the API re-checks everything). */
export function validateFile(
  file: Pick<File, "type" | "size">,
  limit?: MediaLimit,
): string | null {
  if (file.size <= 0) return "The file is empty.";
  if (!limit) return null;
  if (limit.mimeTypes.length > 0 && !limit.mimeTypes.includes(file.type)) {
    return "This file type is not allowed.";
  }
  if (file.size > limit.maxBytes) {
    return `The file is too large (max ${Math.round(limit.maxBytes / (1024 * 1024))} MB).`;
  }
  return null;
}

/** Byte ranges for each multipart part (1-based part numbers). */
export function planParts(size: number, partSize: number) {
  const parts: { partNumber: number; start: number; end: number }[] = [];
  for (let start = 0, n = 1; start < size; start += partSize, n += 1) {
    parts.push({ partNumber: n, start, end: Math.min(size, start + partSize) });
  }
  return parts;
}

function putWithProgress(
  url: string,
  body: Blob,
  headers: Record<string, string>,
  onProgress: (loaded: number) => void,
  signal?: AbortSignal,
): Promise<{ status: number; etag: string | null }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [name, value] of Object.entries(headers))
      xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onload = () =>
      resolve({ status: xhr.status, etag: xhr.getResponseHeader("ETag") });
    xhr.onerror = () =>
      reject(new UploadError("Network error during upload", "NETWORK_ERROR"));
    xhr.onabort = () => reject(new UploadError("Upload cancelled", "ABORTED"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}

async function waitUntilReady(
  media: MediaView,
  signal?: AbortSignal,
): Promise<MediaView> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let delay = 350;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw new UploadError("Upload cancelled", "ABORTED");
    if (media.status === "READY") return media;
    if (media.status === "FAILED" || media.status === "DELETED")
      throw new UploadError(
        "The file could not be processed. Try another file.",
        "MEDIA_FAILED",
      );
    await new Promise((resolve) => setTimeout(resolve, delay));
    if (signal?.aborted) throw new UploadError("Upload cancelled", "ABORTED");
    media = await api.get<MediaView>(`/media/${seg(media.id)}`, { signal });
    delay = Math.min(delay * 1.5, 5000);
  }
  throw new UploadError(
    "Processing is taking longer than expected. Try again later.",
    "MEDIA_TIMEOUT",
  );
}

/** Uploads one file and returns the media view (READY unless waitForReady=false). */
export async function uploadFile(
  file: File,
  options: UploadOptions,
): Promise<MediaView> {
  const report = (phase: UploadPhase, loaded: number) =>
    options.onProgress?.({ phase, loaded, total: file.size });
  report("validating", 0);
  const invalid = validateFile(file, options.limit);
  if (invalid) throw new UploadError(invalid, "INVALID_FILE");

  const init = await api.post<UploadInit>("/media/uploads", {
    kind: options.kind,
    mime: file.type,
    sizeBytes: file.size,
    fileName: file.name.slice(0, 200),
  });

  report("uploading", 0);
  let parts: { partNumber: number; etag: string }[] | undefined;
  if (init.upload.method === "PUT") {
    const result = await putWithProgress(
      init.upload.url,
      file,
      init.upload.headers,
      (loaded) => report("uploading", loaded),
      options.signal,
    );
    if (result.status < 200 || result.status >= 300)
      throw new UploadError("Upload failed. Please retry.", "UPLOAD_FAILED");
  } else {
    parts = await uploadMultipart(
      file,
      init.mediaId,
      init.upload,
      (loaded) => report("uploading", loaded),
      options.signal,
    );
  }

  report("finishing", file.size);
  const media = await api.post<MediaView>(
    `/media/uploads/${seg(init.mediaId)}/complete`,
    { parts },
  );
  if (options.waitForReady === false) return media;
  if (media.status !== "READY") report("processing", file.size);
  const ready = await waitUntilReady(media, options.signal);
  report("ready", file.size);
  return ready;
}

async function uploadMultipart(
  file: File,
  mediaId: string,
  upload: Extract<UploadInit["upload"], { method: "MULTIPART" }>,
  onProgress: (loaded: number) => void,
  signal?: AbortSignal,
) {
  const urls = new Map(upload.parts.map((p) => [p.partNumber, p.url]));
  const plan = planParts(file.size, upload.partSize);
  const loadedByPart = new Map<number, number>();
  const done: { partNumber: number; etag: string }[] = [];
  const emit = () =>
    onProgress([...loadedByPart.values()].reduce((a, b) => a + b, 0));

  const refreshUrl = async (partNumber: number) => {
    const fresh = await api.post<{
      parts: { partNumber: number; url: string }[];
    }>(`/media/uploads/${seg(mediaId)}/parts`, { partNumbers: [partNumber] });
    for (const part of fresh.parts) urls.set(part.partNumber, part.url);
  };

  /** One attempt: the part's ETag on success, null when it should be retried. */
  const attemptPart = async (part: (typeof plan)[number]) => {
    const url = urls.get(part.partNumber);
    if (!url) throw new UploadError("Missing part URL", "EXPIRED");
    const result = await putWithProgress(
      url,
      file.slice(part.start, part.end),
      {},
      (loaded) => {
        loadedByPart.set(part.partNumber, loaded);
        emit();
      },
      signal,
    );
    const ok = result.status >= 200 && result.status < 300;
    if (ok && result.etag) return result.etag;
    // 403: the presigned URL expired; anything else is retried as is.
    if (result.status === 403) await refreshUrl(part.partNumber);
    return null;
  };

  const uploadPart = async (part: (typeof plan)[number]) => {
    for (let attempt = 1; attempt <= PART_RETRIES; attempt += 1) {
      if (signal?.aborted) throw new UploadError("Upload cancelled", "ABORTED");
      let etag: string | null = null;
      try {
        etag = await attemptPart(part);
      } catch (error) {
        const aborted =
          error instanceof UploadError && error.code === "ABORTED";
        if (aborted || attempt === PART_RETRIES) throw error;
        await refreshUrl(part.partNumber).catch(() => {});
      }
      if (etag) {
        loadedByPart.set(part.partNumber, part.end - part.start);
        emit();
        done.push({ partNumber: part.partNumber, etag });
        return;
      }
      loadedByPart.set(part.partNumber, 0);
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
    throw new UploadError(
      "A part of the upload failed. Please retry.",
      "PART_FAILED",
    );
  };

  const queue = [...plan];
  const workers = Array.from(
    { length: Math.min(PARALLEL_PARTS, queue.length) },
    async () => {
      while (queue.length > 0) {
        const next = queue.shift();
        if (next) await uploadPart(next);
      }
    },
  );
  await Promise.all(workers);
  return done.sort((a, b) => a.partNumber - b.partNumber);
}

/** Message for any error the uploader can throw. */
export function uploadErrorMessage(error: unknown): string {
  if (error instanceof UploadError) return error.message;
  if (error instanceof ApiError) return error.message;
  return "Upload failed. Please retry.";
}
