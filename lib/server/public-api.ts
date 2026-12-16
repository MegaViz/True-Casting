/**
 * Server-side reads of the API's public endpoints for landing pages
 * (server components, ISR). Failures return null so a page can render its
 * fallback instead of erroring when the API is unreachable at build time.
 * Reads given a schema also return null when the response does not match it.
 */
import type { z } from "zod";
import type { ListingType, PublicProfile } from "@/lib/api/types";
import { BACKEND_URL } from "@/lib/server/config";
import {
  checkShape,
  listingIndexSchema,
  profileIndexSchema,
  publicProfileSchema,
} from "@/lib/server/public-schemas";

export async function publicGet<T>(
  path: string,
  options: { revalidate: number; locale?: string } = { revalidate: 300 },
  schema?: z.ZodType<T>,
): Promise<T | null> {
  try {
    const response = await fetch(`${BACKEND_URL}/api/v1${path}`, {
      headers: {
        Accept: "application/json",
        ...(options.locale ? { "Accept-Language": options.locale } : {}),
      },
      next: { revalidate: options.revalidate },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { success?: boolean; data?: T };
    if (body.success === false || body.data == null) return null;
    return checkShape(path, body.data, schema);
  } catch {
    return null;
  }
}

/** Like publicGet, but distinguishes "not found" (404) from other failures. */
export async function publicGetOrNotFound<T>(
  path: string,
  revalidate: number,
  schema?: z.ZodType<T>,
): Promise<{ data: T } | { notFound: true } | null> {
  try {
    const response = await fetch(`${BACKEND_URL}/api/v1${path}`, {
      headers: { Accept: "application/json" },
      next: { revalidate },
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 404) return { notFound: true };
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: unknown };
    const data = body.data ? checkShape(path, body.data, schema) : null;
    return data ? { data } : null;
  } catch {
    return null;
  }
}

export function getPublicListingIndex(options: {
  after?: string;
  type?: ListingType;
  limit?: number;
}) {
  const query = new URLSearchParams();
  if (options.after) query.set("after", options.after);
  if (options.type) query.set("type", options.type);
  if (options.limit) query.set("limit", String(options.limit));
  const suffix = query.size ? `?${query}` : "";
  return publicGet(
    `/public/listings/index/shares${suffix}`,
    { revalidate: 120 },
    listingIndexSchema,
  );
}

/**
 * Public profile by handle. 404 and 410 (deleted account) both become
 * "notFound": a page cannot answer 410 in the App Router, and both tell
 * crawlers to drop the URL. null means the API could not be reached.
 */
export async function getPublicProfile(
  handle: string,
): Promise<{ data: PublicProfile } | { notFound: true } | null> {
  try {
    const response = await fetch(
      `${BACKEND_URL}/api/v1/public/profiles/${encodeURIComponent(handle)}`,
      {
        headers: { Accept: "application/json" },
        next: { revalidate: 120 },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (response.status === 404 || response.status === 410)
      return { notFound: true };
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: unknown };
    const data = body.data
      ? checkShape(`/public/profiles/${handle}`, body.data, publicProfileSchema)
      : null;
    return data ? { data } : null;
  } catch {
    return null;
  }
}

export function getPublicProfileIndex(options: {
  type: "talent" | "company";
  after?: string;
}) {
  const query = new URLSearchParams({ type: options.type });
  if (options.after) query.set("after", options.after);
  return publicGet(
    `/public/profiles/index?${query}`,
    { revalidate: 300 },
    profileIndexSchema,
  );
}
