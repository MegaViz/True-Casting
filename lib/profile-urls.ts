/**
 * Public profile URLs: talent at `/@handle`, companies at `/c/handle`
 * (context/plans/public-handles.md). The API owns the full rules; this copy
 * only decides whether a URL segment is worth asking the API about.
 */
import { getRequiredSiteUrl } from "@/lib/site-config";

export type ProfileKind = "talent" | "company";

/** Same shape as HANDLE_RE in nestjs-backend/src/core/text/handle.ts. */
const HANDLE_RE = /^[a-z0-9](?:[a-z0-9]|[._](?![._])){1,28}[a-z0-9]$/;

/** Lower-case, trims, drops a leading `@` (also URL-encoded). */
export function normalizeHandle(input: string): string {
  let value = input.trim();
  try {
    value = decodeURIComponent(value);
  } catch {
    // Keep the raw segment; the format check rejects it.
  }
  return value.replace(/^@/, "").toLowerCase();
}

export const isHandleShaped = (handle: string): boolean =>
  HANDLE_RE.test(handle);

export function profilePath(kind: ProfileKind, handle: string): string {
  return kind === "talent" ? `/@${handle}` : `/c/${handle}`;
}

export function profileUrl(kind: ProfileKind, handle: string): string {
  return `${getRequiredSiteUrl()}${profilePath(kind, handle)}`;
}
