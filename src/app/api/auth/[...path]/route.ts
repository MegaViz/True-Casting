import type { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/server/backend-proxy";

/**
 * BFF proxy for every auth endpoint: app/api/auth/<path> forwards to
 * <BACKEND_URL>/api/auth/<path>. Keeps auth cookies first-party (the API stays
 * private) and rewrites Set-Cookie for the frontend domain.
 */
async function handler(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  // copyAuthCookies: auth responses (sign-in, sign-up, refresh) carry the
  // access/refresh token Set-Cookie headers; the proxy also strips any
  // refreshToken from JSON bodies so tokens never reach client JS.
  return proxyToBackend(request, {
    backendPathPrefix: "/api/auth",
    pathParts: path,
    copyAuthCookies: true,
  });
}

// Every verb maps to the same handler: auth routes accept the full CRUD set.
export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
