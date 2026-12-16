/**
 * Next.js 16 proxy (root `proxy.ts` replaces `middleware.ts`):
 * - host routing: `admin.<domain>` serves the admin panel (`/x` → `/admin/x`),
 *   while `/admin` on the main host is a 404 unless ADMIN_ON_MAIN_HOST=true
 *   (or `NEXT_PUBLIC_ADMIN_URL` is unset in development / on `*.vercel.app`);
 * - CSP with a per-request nonce and baseline security headers;
 * - noindex on private surfaces (stricter policy on the admin host).
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { STAFF_SIGN_IN } from "@/lib/auth/routes";
import { HSTS } from "@/lib/security-headers";

function originOf(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    return new URL(value.trim()).origin;
  } catch {
    return null;
  }
}

function hostOf(value: string | undefined): string | null {
  const origin = originOf(value);
  return origin ? new URL(origin).host : null;
}

function listOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => originOf(item))
    .filter((item): item is string => Boolean(item));
}

/** wss:// form of an http(s) origin (CSP needs it listed explicitly). */
function wsOf(origin: string | null): string | null {
  if (!origin) return null;
  return origin.replace(/^http/, "ws");
}

function socketOrigins(): string[] {
  const raw =
    process.env.NEXT_PUBLIC_API_WS_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!raw) return [];
  try {
    const url = new URL(raw);
    const secure = url.protocol === "https:" || url.protocol === "wss:";
    return [
      `${secure ? "https" : "http"}://${url.host}`,
      `${secure ? "wss" : "ws"}://${url.host}`,
    ];
  } catch {
    return [];
  }
}

function unique(sources: (string | null | undefined)[]): string {
  return [...new Set(sources.filter((s): s is string => Boolean(s)))].join(" ");
}

function buildCSP(options: {
  isDevelopment: boolean;
  /** null on the statically rendered marketing site, where no per-request nonce can exist. */
  nonce: string | null;
  /** The admin host frames nothing but the storage origin (PDF document preview). */
  isAdminHost: boolean;
  /** Google Identity Services (sign-in, deletion confirmation) on this path. */
  google?: boolean;
  /** Razorpay Checkout on this path. */
  razorpay?: boolean;
}): string {
  const { isDevelopment, nonce, isAdminHost, google, razorpay } = options;
  // Third-party widgets only where they are used; admin and landing stay closed.
  const providerConnect = [
    ...(google ? ["https://accounts.google.com/gsi/"] : []),
    ...(razorpay
      ? ["https://api.razorpay.com", "https://lumberjack.razorpay.com"]
      : []),
  ];
  const providerFrames = [
    ...(google ? ["https://accounts.google.com/gsi/"] : []),
    ...(razorpay
      ? ["https://api.razorpay.com", "https://checkout.razorpay.com"]
      : []),
  ];
  // Production allows them through 'strict-dynamic'; development lists the hosts.
  const providerScripts = isDevelopment
    ? [
        ...(google ? ["https://accounts.google.com/gsi/client"] : []),
        ...(razorpay ? ["https://checkout.razorpay.com"] : []),
      ]
    : [];
  // Media CDN and the storage endpoint that receives presigned uploads.
  const mediaOrigins = [
    originOf(process.env.NEXT_PUBLIC_MEDIA_URL),
    ...listOrigins(process.env.NEXT_PUBLIC_UPLOAD_ORIGINS),
    originOf(process.env.NEXT_PUBLIC_B2_S3_ENDPOINT),
  ];
  const devSources = isDevelopment
    ? [
        "ws://localhost:3000",
        originOf(process.env.BACKEND_URL),
        wsOf(originOf(process.env.BACKEND_URL)),
      ]
    : [];

  const connectSrc = unique([
    "'self'",
    ...socketOrigins(),
    ...mediaOrigins,
    ...listOrigins(process.env.CORS_ALLOWED_ORIGINS),
    ...devSources,
    ...providerConnect,
  ]);
  const mediaSrc = unique(["'self'", "data:", "blob:", ...mediaOrigins]);
  // Embeds (PDF previews on the storage host, optional video hosts) are listed, never any https origin.
  const frameSrc = isAdminHost
    ? unique(mediaOrigins) || "'none'"
    : unique([
        "'self'",
        ...mediaOrigins,
        ...listOrigins(process.env.CSP_FRAME_ORIGINS),
        ...providerFrames,
      ]);

  // Dev needs 'unsafe-eval'/'unsafe-inline' for HMR; production relies on the
  // nonce plus 'strict-dynamic' so injected tags without a nonce stay blocked.
  // The marketing pages are prerendered (CDN-cacheable), so their inline
  // framework scripts cannot carry a nonce: they run under 'unsafe-inline' and
  // the external bundles are pinned by SRI hashes (experimental.sri). Signed-in
  // and auth surfaces keep the strict nonce policy.
  const scriptSrc = isDevelopment
    ? `script-src 'self' ${nonce ? `'nonce-${nonce}' ` : ""}'unsafe-eval' 'unsafe-inline'${providerScripts.map((s) => ` ${s}`).join("")}`
    : nonce
      ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`
      : "script-src 'self' 'unsafe-inline'";

  const directives = [
    "default-src 'self'",
    scriptSrc,
    "worker-src 'self' blob:",
    `style-src 'self' 'unsafe-inline'${google ? " https://accounts.google.com/gsi/style" : ""}`,
    // Presigned private-media URLs live on the storage host (already in mediaOrigins).
    `img-src ${unique(["'self'", "data:", "blob:", ...mediaOrigins, ...(razorpay ? ["https://cdn.razorpay.com"] : [])])}`,
    `media-src ${mediaSrc}`,
    "font-src 'self' data:",
    `connect-src ${connectSrc}`,
    `frame-src ${frameSrc}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ];
  if (!isDevelopment) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}

// Surfaces that must never be indexed (robots.txt only blocks crawling).
const NOINDEX_PREFIXES = [
  "/auth",
  "/api",
  "/company",
  "/home",
  "/admin",
  "/settings",
];

function isPrivateSurface(pathname: string): boolean {
  return NOINDEX_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Paths served as-is on the admin host (not prefixed with /admin). */
const ADMIN_HOST_PASSTHROUGH = ["/admin", "/api", "/auth", "/_next", "/brand"];

function adminHostPath(pathname: string): string | null {
  if (
    ADMIN_HOST_PASSTHROUGH.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    ) ||
    /\.[a-z0-9]+$/i.test(pathname)
  ) {
    return null;
  }
  return pathname === "/" ? "/admin" : `/admin${pathname}`;
}

/**
 * Typed shortcuts into the panel: `/super-admin`, `/superadmin`,
 * `/admin/dashboard` and `/admin/sign-in` all land on pages that exist.
 * Unauthenticated visitors are then sent to /auth/staff by the panel guard.
 */
function adminAlias(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (/^\/(?:super-?admin|admin)\/(?:sign-?in|login)$/i.test(path))
    return STAFF_SIGN_IN;
  const alias = path.match(/^\/(?:super-?admin|admin\/dashboard)(\/.*)?$/i);
  return alias ? `/admin${alias[1] ?? ""}` : null;
}

const VERCEL_APP_HOST = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.vercel\.app$/;

function allowsAdminOnMainHost(
  requestHost: string,
  adminHost: string | null,
  isDevelopment: boolean,
): boolean {
  if (process.env.ADMIN_ON_MAIN_HOST === "true") return true;
  if (process.env.ADMIN_ON_MAIN_HOST === "false" || adminHost) return false;
  const hostname = requestHost.split(":")[0] ?? "";
  return isDevelopment || VERCEL_APP_HOST.test(hostname);
}

export default function proxy(request: NextRequest) {
  const isDevelopment = process.env.NODE_ENV === "development";
  const { pathname } = request.nextUrl;

  const aliasTarget = adminAlias(pathname);
  if (aliasTarget) {
    const url = request.nextUrl.clone();
    url.pathname = aliasTarget;
    return NextResponse.redirect(url);
  }
  const requestHost = request.headers.get("host")?.toLowerCase() ?? "";
  const adminHost =
    hostOf(process.env.NEXT_PUBLIC_ADMIN_URL)?.toLowerCase() ?? null;
  const onAdminHost = Boolean(adminHost && requestHost === adminHost);
  // Without an admin host configured, development and *.vercel.app deployments
  // expose /admin on the main host; custom production domains stay isolated (NV-02).
  const adminOnMainHost = allowsAdminOnMainHost(
    requestHost,
    adminHost,
    isDevelopment,
  );

  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  const isStaffAuthPath =
    pathname === "/auth/staff" || pathname.startsWith("/auth/staff/");

  // Admin pages and staff sign-in only exist on the admin host (or when the
  // flag allows them on the main host for previews).
  if (!onAdminHost && !adminOnMainHost && (isAdminPath || isStaffAuthPath)) {
    return new NextResponse("Not found", {
      status: 404,
      headers: { "X-Robots-Tag": "noindex, nofollow" },
    });
  }

  const privateSurface = onAdminHost || isPrivateSurface(pathname);
  const nonce = privateSurface ? crypto.randomUUID() : null;
  const under = (prefix: string) =>
    pathname === prefix || pathname.startsWith(`${prefix}/`);
  // Staff can never use Google; members use it to sign in and to confirm deletion.
  const google =
    !onAdminHost &&
    !under("/auth/staff") &&
    (under("/auth") || under("/home/settings") || under("/company/settings"));
  const razorpay =
    !onAdminHost && (under("/company/wallet") || under("/company/listings"));
  const csp = buildCSP({
    isDevelopment,
    nonce,
    isAdminHost: onAdminHost,
    google,
    razorpay,
  });

  const applySecurityHeaders = (response: NextResponse): NextResponse => {
    // Google and Razorpay pop-ups need to talk back to the opener (T10).
    response.headers.set(
      "Cross-Origin-Opener-Policy",
      google || razorpay ? "same-origin-allow-popups" : "same-origin",
    );
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set(
      "Referrer-Policy",
      // Pages that carry a token in the URL never leak it through Referer.
      under("/auth/company/accept") ||
        under("/auth/reset-password") ||
        under("/auth/verify-email") ||
        under("/auth/unsubscribe") ||
        under("/auth/staff/accept")
        ? "no-referrer"
        : "strict-origin-when-cross-origin",
    );
    response.headers.set("Strict-Transport-Security", HSTS);
    response.headers.set(
      "Permissions-Policy",
      "geolocation=(), microphone=(), camera=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()",
    );
    response.headers.set("Content-Security-Policy", csp);
    if (privateSurface)
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  };

  const requestHeaders = new Headers(request.headers);
  if (nonce) requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", csp);

  if (onAdminHost) {
    const target = adminHostPath(pathname);
    if (target) {
      const url = request.nextUrl.clone();
      url.pathname = target;
      return applySecurityHeaders(
        NextResponse.rewrite(url, { request: { headers: requestHeaders } }),
      );
    }
  }

  return applySecurityHeaders(
    NextResponse.next({ request: { headers: requestHeaders } }),
  );
}

export const config = {
  // Skips static assets.
  matcher: [
    "/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
