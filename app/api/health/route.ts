import { NextResponse } from "next/server";

/**
 * Liveness probe for the frontend deployment (wired up in vercel.json).
 * Deliberately static: it must never touch the backend or database, so
 * load-balancer probes cannot cascade an API outage into the frontend tier.
 * Runtime dependency status lives on each backend's own /health endpoint.
 */
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json({
    status: "ok",
    service: "true-casting-web",
    timestamp: new Date().toISOString(),
  });
}
