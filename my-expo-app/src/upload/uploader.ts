/**
 * Direct-to-storage uploads (docs/plans/PHASE_3_MOBILE.md §5.5):
 * `POST /media/uploads` → one presigned PUT (< 8 MB) or multipart (8 MB parts,
 * 3 in parallel, 3 retries each, fresh URLs on expiry) → `complete` → wait
 * until the asset is READY. Finished parts are persisted in MMKV, so a retry
 * after a network drop or an app restart only sends the missing parts.
 */
import { api, seg } from '@/api/client';
import { ApiError } from '@/api/errors';
import type { MediaKind, MediaLimit, MediaView, UploadInit } from '@/api/types';
import i18n from '@/i18n';
import { prefs, storage } from '@/lib/storage';

export type UploadPhase = 'preparing' | 'uploading' | 'finishing' | 'processing' | 'ready';

export interface UploadProgress {
  phase: UploadPhase;
  loaded: number;
  total: number;
}

export interface LocalFile {
  uri: string;
  mimeType: string;
  name?: string;
  size?: number;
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
const RESUME_PREFIX = 'upload.resume.';
const RESUME_TTL_MS = 20 * 60 * 60 * 1000;

export class UploadError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
    this.name = 'UploadError';
  }
}

/** Client-side mirror of the API media policy (the API re-checks everything). */
export function validateFile(
  file: { mimeType: string; size: number; durationMs?: number | null },
  limit?: MediaLimit
): string | null {
  if (file.size <= 0) return i18n.t('The file is empty.');
  if (!limit) return null;
  if (limit.mimeTypes.length > 0 && !limit.mimeTypes.includes(file.mimeType)) {
    return i18n.t('This file type is not allowed.');
  }
  if (file.size > limit.maxBytes) {
    return i18n.t('The file is too large (max {{mb}} MB).', {
      mb: Math.round(limit.maxBytes / (1024 * 1024)),
    });
  }
  if (
    limit.maxDurationSeconds &&
    file.durationMs &&
    file.durationMs / 1000 > limit.maxDurationSeconds + 1
  ) {
    return i18n.t('The video is too long (max {{seconds}} seconds).', {
      seconds: limit.maxDurationSeconds,
    });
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

interface ResumeState {
  mediaId: string;
  partSize: number;
  size: number;
  kind: MediaKind;
  done: { partNumber: number; etag: string }[];
  savedAt: number;
}

const resumeKey = (uri: string, kind: MediaKind) => `${RESUME_PREFIX}${kind}.${uri}`;

/** Drops stale resume records (called on start). */
export function pruneUploadResumeState(now = Date.now()) {
  for (const key of storage.getAllKeys()) {
    if (!key.startsWith(RESUME_PREFIX)) continue;
    const state = prefs.getJson<ResumeState>(key);
    if (!state || now - state.savedAt > RESUME_TTL_MS) prefs.remove(key);
  }
}

function putWithProgress(
  url: string,
  body: Blob,
  headers: Record<string, string>,
  onProgress: (loaded: number) => void,
  signal?: AbortSignal
): Promise<{ status: number; etag: string | null }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onload = () => resolve({ status: xhr.status, etag: xhr.getResponseHeader('ETag') });
    xhr.onerror = () =>
      reject(
        new UploadError(i18n.t('Network error during upload. Please retry.'), 'NETWORK_ERROR')
      );
    xhr.onabort = () => reject(new UploadError(i18n.t('Upload cancelled'), 'ABORTED'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(body);
  });
}

async function waitUntilReady(media: MediaView, signal?: AbortSignal): Promise<MediaView> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let delay = 350;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw new UploadError(i18n.t('Upload cancelled'), 'ABORTED');
    if (media.status === 'READY') return media;
    if (media.status === 'FAILED' || media.status === 'DELETED')
      throw new UploadError(
        i18n.t('The file could not be processed. Try another file.'),
        'MEDIA_FAILED'
      );
    await new Promise((resolve) => setTimeout(resolve, delay));
    if (signal?.aborted) throw new UploadError(i18n.t('Upload cancelled'), 'ABORTED');
    media = await api.get<MediaView>(`/media/${seg(media.id)}`, { signal });
    delay = Math.min(delay * 1.5, 5000);
  }
  throw new UploadError(
    i18n.t('Processing is taking longer than expected. Try again later.'),
    'MEDIA_TIMEOUT'
  );
}

/** Normalizes non-standard mobile MIME aliases (e.g. `image/jpg` → `image/jpeg`). */
export function normalizeMime(mime: string): string {
  const clean = mime.trim().toLowerCase().split(';')[0] ?? '';
  if (clean === 'image/jpg' || clean === 'image/pjpeg') return 'image/jpeg';
  return clean;
}

/** Detects the real image/PDF MIME type from the leading magic bytes. */
export function sniffMimeFromBytes(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  const ascii = (start: number, end: number) =>
    bytes.length >= end ? String.fromCharCode(...bytes.subarray(start, end)) : '';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(4, 8) === 'ftyp' && /^(heic|heix|hevc|hevx|mif1|msf1)$/.test(ascii(8, 12))) {
    return 'image/heic';
  }
  if (ascii(0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

async function resolveUploadMime(blob: Blob, declaredMime: string): Promise<string> {
  const normalized = normalizeMime(declaredMime);
  if (typeof FileReader === 'undefined' || typeof blob.slice !== 'function') {
    return normalized;
  }
  try {
    const head = blob.slice(0, 16);
    const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        reader.result instanceof ArrayBuffer
          ? resolve(reader.result)
          : reject(new Error('Unexpected reader result'));
      reader.onerror = () => reject(reader.error ?? new Error('Read failed'));
      reader.readAsArrayBuffer(head);
    });
    return sniffMimeFromBytes(new Uint8Array(buffer)) ?? normalized;
  } catch {
    return normalized;
  }
}

/** Uploads one local file and returns the media view (READY unless waitForReady=false). */
export async function uploadFile(file: LocalFile, options: UploadOptions): Promise<MediaView> {
  options.onProgress?.({ phase: 'preparing', loaded: 0, total: file.size ?? 0 });
  const blob = await (await fetch(file.uri)).blob();
  const size = blob.size;
  const mimeType = await resolveUploadMime(blob, file.mimeType);
  const report = (phase: UploadPhase, loaded: number) =>
    options.onProgress?.({ phase, loaded, total: size });
  const invalid = validateFile({ mimeType, size }, options.limit);
  if (invalid) throw new UploadError(invalid, 'INVALID_FILE');

  const key = resumeKey(file.uri, options.kind);
  const resume = prefs.getJson<ResumeState>(key);
  let mediaId: string;
  let parts: { partNumber: number; etag: string }[] | undefined;

  if (resume && resume.size === size && Date.now() - resume.savedAt < RESUME_TTL_MS) {
    mediaId = resume.mediaId;
    report('uploading', 0);
    parts = await uploadMultipart(
      blob,
      key,
      resume,
      [],
      (loaded) => report('uploading', loaded),
      options.signal
    );
  } else {
    const init = await api.post<UploadInit>('/media/uploads', {
      kind: options.kind,
      mime: mimeType,
      sizeBytes: size,
      fileName: (file.name ?? 'upload').slice(0, 200),
    });
    mediaId = init.mediaId;
    report('uploading', 0);
    if (init.upload.method === 'PUT') {
      const result = await putWithProgress(
        init.upload.url,
        blob,
        init.upload.headers,
        (loaded) => report('uploading', loaded),
        options.signal
      );
      if (result.status < 200 || result.status >= 300)
        throw new UploadError(i18n.t('Upload failed. Please retry.'), 'UPLOAD_FAILED');
    } else {
      const state: ResumeState = {
        mediaId,
        partSize: init.upload.partSize,
        size,
        kind: options.kind,
        done: [],
        savedAt: Date.now(),
      };
      prefs.setJson(key, state);
      parts = await uploadMultipart(
        blob,
        key,
        state,
        init.upload.parts,
        (loaded) => report('uploading', loaded),
        options.signal
      );
    }
  }
  report('finishing', size);
  const media = await api.post<MediaView>(`/media/uploads/${seg(mediaId)}/complete`, { parts });
  prefs.remove(key);

  if (options.waitForReady === false) return media;
  if (media.status !== 'READY') report('processing', size);
  const ready = await waitUntilReady(media, options.signal);
  report('ready', size);
  return ready;
}

async function uploadMultipart(
  blob: Blob,
  key: string,
  state: ResumeState,
  initialUrls: { partNumber: number; url: string }[],
  onProgress: (loaded: number) => void,
  signal?: AbortSignal
) {
  const urls = new Map(initialUrls.map((p) => [p.partNumber, p.url]));
  const plan = planParts(state.size, state.partSize);
  const finished = new Map(state.done.map((p) => [p.partNumber, p.etag]));
  const loadedByPart = new Map<number, number>();
  for (const part of plan) {
    if (finished.has(part.partNumber)) loadedByPart.set(part.partNumber, part.end - part.start);
  }
  const emit = () => onProgress([...loadedByPart.values()].reduce((a, b) => a + b, 0));
  emit();

  const refreshUrls = async (partNumbers: number[]) => {
    for (let i = 0; i < partNumbers.length; i += 100) {
      const fresh = await api.post<{ parts: { partNumber: number; url: string }[] }>(
        `/media/uploads/${seg(state.mediaId)}/parts`,
        { partNumbers: partNumbers.slice(i, i + 100) }
      );
      for (const part of fresh.parts) urls.set(part.partNumber, part.url);
    }
  };

  const pending = plan.filter((part) => !finished.has(part.partNumber));
  const missingUrls = pending.filter((part) => !urls.has(part.partNumber)).map((p) => p.partNumber);
  if (missingUrls.length > 0) await refreshUrls(missingUrls);

  const persist = () => {
    state.done = [...finished.entries()].map(([partNumber, etag]) => ({ partNumber, etag }));
    state.savedAt = Date.now();
    prefs.setJson(key, state);
  };

  const attemptPart = async (part: (typeof plan)[number]) => {
    const url = urls.get(part.partNumber);
    if (!url) throw new UploadError(i18n.t('Upload link expired. Please retry.'), 'EXPIRED');
    const result = await putWithProgress(
      url,
      blob.slice(part.start, part.end),
      {},
      (loaded) => {
        loadedByPart.set(part.partNumber, loaded);
        emit();
      },
      signal
    );
    if (result.status >= 200 && result.status < 300 && result.etag) return result.etag;
    if (result.status === 403) await refreshUrls([part.partNumber]);
    return null;
  };

  const uploadPart = async (part: (typeof plan)[number]) => {
    for (let attempt = 1; attempt <= PART_RETRIES; attempt += 1) {
      if (signal?.aborted) throw new UploadError(i18n.t('Upload cancelled'), 'ABORTED');
      let etag: string | null = null;
      try {
        etag = await attemptPart(part);
      } catch (error) {
        const aborted = error instanceof UploadError && error.code === 'ABORTED';
        if (aborted || attempt === PART_RETRIES) throw error;
        await refreshUrls([part.partNumber]).catch(() => {});
      }
      if (etag) {
        loadedByPart.set(part.partNumber, part.end - part.start);
        finished.set(part.partNumber, etag);
        persist();
        emit();
        return;
      }
      loadedByPart.set(part.partNumber, 0);
      await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
    }
    throw new UploadError(i18n.t('A part of the upload failed. Please retry.'), 'PART_FAILED');
  };

  const queue = [...pending];
  const workers = Array.from({ length: Math.min(PARALLEL_PARTS, queue.length) }, async () => {
    while (queue.length > 0) {
      const next = queue.shift();
      if (next) await uploadPart(next);
    }
  });
  await Promise.all(workers);
  return [...finished.entries()]
    .map(([partNumber, etag]) => ({ partNumber, etag }))
    .sort((a, b) => a.partNumber - b.partNumber);
}

/** Message for any error the uploader can throw. */
export function uploadErrorMessage(error: unknown): string {
  if (error instanceof UploadError) return error.message;
  if (error instanceof ApiError) return error.message;
  return i18n.t('Upload failed. Please retry.');
}
