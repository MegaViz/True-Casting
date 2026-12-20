/**
 * Server-side backend proxy configuration.
 *
 * Browser code should call the frontend origin. Only server-side proxy code
 * should know the real backend origin.
 */

function trimTrailingSlash(value: string): string {
  return value.endsWith("/") ? value.slice(0, -1) : value;
}

function normalizeOrigin(value: string): string {
  return new URL(value.trim()).origin;
}

const getBackendUrl = () => {
  // PRIORITY 1: Dedicated server-only variable never filtered, never confused
  // with the frontend origin.  Set this in the Vercel dashboard (or any host's
  // env panel) to the actual backend domain (e.g. https://api.truecasting.in).
  // Using a server-only name (no NEXT_PUBLIC_ prefix) means it is invisible to
  // the browser and cannot accidentally equal the frontend origin.
  const dedicated = process.env.BACKEND_URL?.trim();
  if (dedicated) {
    try {
      return trimTrailingSlash(normalizeOrigin(dedicated));
    } catch {
      // Fall through to NEXT_PUBLIC_* candidates below
    }
  }

  // PRIORITY 2: NEXT_PUBLIC_* candidates filter out anything that resolves
  // to the frontend origin to avoid proxy loops where the proxy calls itself.
  const frontendOrigins = [
    process.env.FRONTEND_URL,
    process.env.NEXT_PUBLIC_FRONTEND_URL,
  ]
    .filter((value): value is string => Boolean(value?.trim()))
    .map((value) => trimTrailingSlash(normalizeOrigin(value)));

  const candidates = [
    process.env.NEXT_PUBLIC_BACKEND_URL,
    process.env.NEXT_PUBLIC_API_URL,
  ]
    .filter((value): value is string => Boolean(value?.trim()))
    .map((value) => trimTrailingSlash(normalizeOrigin(value)))
    .filter((value) => !frontendOrigins.includes(value));

  if (candidates.length === 0) {
    if (process.env.NEXT_PHASE === "phase-production-build") {
      return "http://localhost:5003";
    }
    throw new Error(
      "Missing required server environment variable: BACKEND_URL. " +
        "Set BACKEND_URL (server-only) or NEXT_PUBLIC_API_URL to the backend origin.",
    );
  }

  const backendUrl = candidates[0];

  if (process.env.NODE_ENV === "development") {
    if (backendUrl.includes(":3000")) {
      console.warn(
        "WARNING: BACKEND_URL points to port 3000, which is normally the frontend port. This may cause proxy loops.",
      );
    }
  }

  return backendUrl;
};

export const BACKEND_URL = getBackendUrl();
