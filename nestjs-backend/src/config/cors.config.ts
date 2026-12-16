/**
 * CORS policy for credentialed cookie auth: a strict origin allow-list built
 * from CORS_ALLOWED_ORIGINS plus FRONTEND_URL / BACKEND_URL. `validateRequestOrigin`
 * also backs the trusted-origin (CSRF) guard.
 */
import { envConfig } from "./env.validation";

export const CORS_ALLOWED_HEADERS = [
  "Content-Type",
  "Authorization",
  "X-Requested-With",
];

export const CORS_EXPOSED_HEADERS = [
  "RateLimit-Limit",
  "RateLimit-Remaining",
  "RateLimit-Reset",
  "Retry-After",
  "Server-Timing",
];

export function getAllowedCorsOrigins(): string[] {
  const explicit = (envConfig.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  // Always include FRONTEND_URL and BACKEND_URL as allowed origins.
  const implicit: string[] = [];
  if (envConfig.FRONTEND_URL) implicit.push(envConfig.FRONTEND_URL);
  if (envConfig.BACKEND_URL) implicit.push(envConfig.BACKEND_URL);

  // In development allow localhost origins automatically.
  if (!envConfig.IS_NODE_PRODUCTION) {
    implicit.push("http://localhost:3000", "http://localhost:5003");
  }

  const merged = [...new Set([...explicit, ...implicit])];
  return merged;
}

export interface OriginValidationResult {
  allowed: boolean;
  reason?: string;
}

/** An origin is allowed if its normalized
 *  origin matches a configured CORS origin (also tolerates trailing slashes). */
export function validateRequestOrigin(
  origin: string | undefined | null,
): OriginValidationResult {
  if (!origin) {
    return {
      allowed: !envConfig.IS_NODE_PRODUCTION,
      reason: "no-origin",
    };
  }
  let candidate: URL;
  try {
    candidate = new URL(origin);
  } catch {
    return { allowed: false, reason: "invalid-origin" };
  }
  const allowedOrigins = getAllowedCorsOrigins();
  const match = allowedOrigins.some((allowed) => {
    try {
      return new URL(allowed).origin === candidate.origin;
    } catch {
      return false;
    }
  });
  return { allowed: match };
}

/** CSP connect-src directive: allowed CORS origins plus frontend/backend URLs. */
export function getCspConnectSrc(): string[] {
  const origins = new Set<string>(["'self'"]);
  for (const o of getAllowedCorsOrigins()) origins.add(o);
  if (envConfig.FRONTEND_URL) origins.add(envConfig.FRONTEND_URL);
  if (envConfig.BACKEND_URL) origins.add(envConfig.BACKEND_URL);
  return Array.from(origins);
}
