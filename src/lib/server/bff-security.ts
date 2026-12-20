/**
 * BFF request hardening (backend gaps G6/G7), kept pure for unit tests:
 * - cookie-bearing mutations must carry an Origin from this site's own
 *   origins (the BFF never invents one);
 * - the browser's IP is forwarded as X-TC-Client-IP with a timestamp and an
 *   HMAC so the API can trust it for rate limits.
 */
import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function originOf(value: string | undefined | null): string | null {
  if (!value?.trim()) return null;
  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
}

/** This deployment's public origins: main site, admin host, extras. */
export function siteOrigins(env: Record<string, string | undefined>): string[] {
  const candidates = [
    env.NEXT_PUBLIC_FRONTEND_URL,
    env.FRONTEND_URL,
    env.NEXT_PUBLIC_ADMIN_URL,
    ...(env.BFF_ALLOWED_ORIGINS ?? "").split(","),
  ];
  return [
    ...new Set(
      candidates
        .map((value) => originOf(value))
        .filter((v): v is string => !!v),
    ),
  ];
}

/**
 * Same-origin check for a mutating request. `selfOrigin` is the origin the
 * request was addressed to (scheme + Host header), which covers preview
 * deployments whose URL is not configured.
 */
export function isTrustedOrigin(
  origin: string | null,
  allowed: readonly string[],
  selfOrigin: string | null,
): boolean {
  const normalized = originOf(origin);
  if (!normalized) return false;
  return normalized === selfOrigin || allowed.includes(normalized);
}

/** First address of an X-Forwarded-For style list, if it is an IP. */
export function firstForwardedIp(value: string | null): string | null {
  const first = value?.split(",")[0]?.trim();
  return first && isIP(first) ? first : null;
}

export function signClientIp(secret: string, ip: string, ts: string): string {
  return createHmac("sha256", secret).update(`${ip}|${ts}`).digest("hex");
}

/** Headers proving the client IP to the API (absent without a secret or IP). */
export function clientIpHeaders(
  secret: string | undefined,
  ip: string | null,
  now: number = Date.now(),
): Record<string, string> {
  if (!secret || !ip) return {};
  const ts = String(now);
  return {
    "x-tc-client-ip": ip,
    "x-tc-ts": ts,
    "x-tc-sig": signClientIp(secret, ip, ts),
  };
}
