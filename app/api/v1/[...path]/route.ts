import type { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/server/backend-proxy";

/**
 * BFF proxy for the main resource API: app/api/v1/<path> forwards to
 * <BACKEND_URL>/api/v1/<path> (tasks, members, dashboard, etc.). Responses are
 * streamed through, so no refresh-token buffering happens here (see proxy).
 */
async function handler(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  // copyAuthCookies is still set so e.g. refreshed sessions relay correctly,
  // but /api/v1 JSON is streamed (not buffered/parsed) as an optimization.
  return proxyToBackend(request, {
    backendPathPrefix: "/api/v1",
    pathParts: path,
    copyAuthCookies: true,
  });
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
