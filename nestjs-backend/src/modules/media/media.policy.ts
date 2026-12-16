/**
 * Per-kind media policy (docs/plans/PHASE_1_BACKEND.md §M3.3): allowed MIME
 * types, size and duration limits, bucket, who may upload, who may view.
 * Pure functions; unit tested.
 */
import type {
  AccountType,
  MediaBucket,
  MediaKind,
  MemberRole,
} from "@prisma/client";

const MB = 1024 * 1024;
const IMAGE = ["image/jpeg", "image/png", "image/webp", "image/heic"];
const VIDEO = ["video/mp4", "video/quicktime"];
const DOC = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
];

export interface MediaKindPolicy {
  mime: string[];
  maxBytes: number;
  maxDurationMs?: number;
  bucket: MediaBucket;
  /** Media of minors always goes to the private bucket. */
  privateForMinors: boolean;
  uploaders: ("TALENT" | "COMPANY" | "STAFF" | "SYSTEM")[];
}

export const MEDIA_POLICIES: Record<MediaKind, MediaKindPolicy> = {
  PROFILE_PHOTO: {
    mime: IMAGE,
    maxBytes: 10 * MB,
    bucket: "PUBLIC_MEDIA",
    privateForMinors: true,
    uploaders: ["TALENT"],
  },
  CASTING_PHOTO: {
    mime: IMAGE,
    maxBytes: 10 * MB,
    bucket: "PUBLIC_MEDIA",
    privateForMinors: true,
    uploaders: ["TALENT"],
  },
  LOGO: {
    mime: IMAGE,
    maxBytes: 10 * MB,
    bucket: "PUBLIC_MEDIA",
    privateForMinors: false,
    uploaders: ["COMPANY"],
  },
  SAMPLE_REEL: {
    mime: VIDEO,
    maxBytes: 100 * MB,
    maxDurationMs: 90_000,
    bucket: "PUBLIC_MEDIA",
    privateForMinors: true,
    uploaders: ["TALENT"],
  },
  SHOWREEL: {
    mime: VIDEO,
    maxBytes: 200 * MB,
    maxDurationMs: 300_000,
    bucket: "PUBLIC_MEDIA",
    privateForMinors: true,
    uploaders: ["TALENT"],
  },
  AUDITION: {
    mime: VIDEO,
    maxBytes: 150 * MB,
    maxDurationMs: 180_000,
    bucket: "PRIVATE_MEDIA",
    privateForMinors: true,
    uploaders: ["TALENT"],
  },
  KYC_DOC: {
    mime: DOC,
    maxBytes: 10 * MB,
    bucket: "PRIVATE_DOCS",
    privateForMinors: true,
    uploaders: ["TALENT", "COMPANY"],
  },
  SELFIE: {
    mime: IMAGE,
    maxBytes: 10 * MB,
    bucket: "PRIVATE_DOCS",
    privateForMinors: true,
    uploaders: ["TALENT"],
  },
  VERIFICATION_DOC: {
    mime: DOC,
    maxBytes: 10 * MB,
    bucket: "PRIVATE_DOCS",
    privateForMinors: false,
    uploaders: ["COMPANY"],
  },
  BANNER: {
    mime: IMAGE,
    maxBytes: 10 * MB,
    bucket: "PUBLIC_MEDIA",
    privateForMinors: false,
    uploaders: ["STAFF"],
  },
  LISTING_REF: {
    mime: DOC,
    maxBytes: 10 * MB,
    bucket: "PUBLIC_MEDIA",
    privateForMinors: false,
    uploaders: ["COMPANY"],
  },
  INVOICE_PDF: {
    mime: ["application/pdf"],
    maxBytes: 10 * MB,
    bucket: "PRIVATE_DOCS",
    privateForMinors: false,
    uploaders: ["SYSTEM"],
  },
  DATA_EXPORT: {
    mime: ["application/json"],
    maxBytes: 200 * MB,
    bucket: "PRIVATE_DOCS",
    privateForMinors: false,
    uploaders: ["SYSTEM"],
  },
};

/** Single presigned PUT below this size; multipart (8 MB parts) above it. */
export const MULTIPART_THRESHOLD = 8 * MB;
export const PART_SIZE = 8 * MB;
export const UPLOAD_URL_TTL_SECONDS = 15 * 60;
/** Image variant widths written by the media processor; clients mirror these keys (`w320` …). */
export const VARIANT_WIDTHS = [320, 720, 1280] as const;
export type VariantKey = `w${(typeof VARIANT_WIDTHS)[number]}`;
export const PRIVATE_VIEW_TTL_SECONDS = 10 * 60;
export const DOCUMENT_REVIEW_TTL_SECONDS = 60;

export interface Uploader {
  role: MemberRole;
  accountType: AccountType | null;
}

export function uploaderClass(
  uploader: Uploader,
): "TALENT" | "COMPANY" | "STAFF" {
  if (uploader.role !== "member") return "STAFF";
  return uploader.accountType === "COMPANY" ? "COMPANY" : "TALENT";
}

export function canUpload(kind: MediaKind, uploader: Uploader): boolean {
  return MEDIA_POLICIES[kind].uploaders.includes(uploaderClass(uploader));
}

export function bucketFor(kind: MediaKind, isMinor: boolean): MediaBucket {
  const policy = MEDIA_POLICIES[kind];
  if (isMinor && policy.privateForMinors && policy.bucket === "PUBLIC_MEDIA")
    return "PRIVATE_MEDIA";
  return policy.bucket;
}

export const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "application/pdf": "pdf",
  "application/json": "json",
};

export const isImageMime = (mime: string) => mime.startsWith("image/");
export const isVideoMime = (mime: string) => mime.startsWith("video/");

/**
 * Magic-byte check against the declared MIME type (the client-supplied
 * Content-Type is never trusted on its own).
 */
export function sniffMatches(mime: string, head: Buffer): boolean {
  const ascii = (start: number, end: number) =>
    head.subarray(start, end).toString("latin1");
  switch (mime) {
    case "image/jpeg":
      return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    case "image/png":
      return head
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case "image/webp":
      return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
    case "image/heic":
      return (
        ascii(4, 8) === "ftyp" &&
        /^(heic|heix|hevc|hevx|mif1|msf1)$/.test(ascii(8, 12))
      );
    case "video/mp4":
    case "video/quicktime":
      return (
        ascii(4, 8) === "ftyp" ||
        ascii(4, 8) === "moov" ||
        ascii(4, 8) === "wide" ||
        ascii(4, 8) === "mdat"
      );
    case "application/pdf":
      return ascii(0, 5) === "%PDF-";
    case "application/json":
      return head.length > 0;
    default:
      return false;
  }
}
