import type { NextConfig } from "next";
import { project } from "./src/config/project";
import { HSTS } from "./src/lib/security-headers";
import { getSiteUrl } from "./src/lib/site-config";

// Note: Runtime security headers (CSP, Permissions-Policy, noindex) are in `src/proxy.ts`.
// This allows them to use runtime environment variables instead of build-time values
// which is critical for multi-environment deployments (QA, UAT, Production)

const nextConfig: NextConfig = {
  redirects() {
    const siteUrl = getSiteUrl();
    const hostname = siteUrl ? new URL(siteUrl).hostname : null;
    const hostAlias = hostname?.startsWith("www.")
      ? hostname.slice(4)
      : hostname && `www.${hostname}`;
    // Keep image links in previously sent emails and legacy marketing URLs working.
    return [
      ...(siteUrl && hostAlias
        ? [
            {
              source:
                "/:path((?!api(?:/|$)|auth(?:/|$)|admin(?:/|$)|company(?:/|$)|member(?:/|$)).*)",
              has: [
                {
                  type: "host" as const,
                  value: hostAlias.replaceAll(".", "\\."),
                },
              ],
              destination: `${siteUrl}/:path`,
              statusCode: 301,
            },
          ]
        : []),
      {
        source: "/logo-text-black.png",
        destination: new URL(project.logos.emailWordmark).pathname,
        permanent: false,
      },
      {
        source: "/logo-text-white.png",
        destination: new URL(project.logos.emailWordmarkDark).pathname,
        permanent: false,
      },
      {
        // The email sign-up form was replaced by the Figma phone + OTP flow.
        source: "/auth/signup/user",
        destination: "/auth/signup",
        permanent: true,
      },
      {
        // Talent profiles are canonical at /@handle; /u/ is only the internal route.
        source: "/u/:handle",
        destination: "/@:handle",
        permanent: true,
      },
      {
        source: "/for-talent",
        destination: "/talent",
        statusCode: 301,
      },
      {
        source: "/for-companies",
        destination: "/companies",
        statusCode: 301,
      },
      {
        source: "/hire",
        destination: "/companies",
        statusCode: 301,
      },
    ];
  },

  rewrites() {
    return {
      // `@` folders are parallel-route slots, so /@handle is served by src/app/(landing)/u/[handle].
      beforeFiles: [{ source: "/@:handle", destination: "/u/:handle" }],
      afterFiles: [],
      fallback: [],
    };
  },

  // Enable typed routes for compile-time route safety (Next.js 15.5 stable)
  typedRoutes: true,

  typescript: {
    tsconfigPath: "tsconfig.next.json",
    // TypeScript error checking ENABLED during build
    // All TypeScript errors will now be visible and must be fixed
    // This ensures type safety and catches errors early
    ignoreBuildErrors: false,
  },

  turbopack: {},

  // Production optimizations
  compress: true,
  generateEtags: true,
  httpAgentOptions: {
    keepAlive: true,
  },
  // Image optimization - Next.js 16 defaults
  images: {
    formats: ["image/webp", "image/avif"],
    minimumCacheTTL: 14400, // Changed from 60s to 4 hours (Next.js 16 default)
    imageSizes: [32, 48, 64, 96, 128, 256, 384], // Removed 16px (Next.js 16 default)
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    dangerouslyAllowSVG: false,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  // Compiler optimizations
  compiler: {
    // Keep warning/error logs in production, strip noisy debug logs
    removeConsole:
      process.env.NODE_ENV === "production"
        ? { exclude: ["error", "warn"] }
        : false,
    // Enable React compiler optimizations
    reactRemoveProperties: process.env.NODE_ENV === "production",
  },

  // React Compiler Support (Next.js 16 stable feature)
  // Automatically memoizes components to reduce unnecessary re-renders
  reactCompiler: true,

  // Experimental features for performance optimization
  experimental: {
    // Two root layouts (marketing, app) have no common layout to compose a 404 from.
    globalNotFound: true,
    // Hash-based script integrity lets public pages stay static (a CSP nonce cannot).
    sri: { algorithm: "sha256" },
    // Optimize package imports for better tree-shaking
    optimizePackageImports: [
      "@animateicons/react",
      "lucide-react",
      "@tanstack/react-query",
      "framer-motion",
      "date-fns",
      "zod",
    ],
  },

  // Every HTML route gets its security headers (CSP, frame, referrer, permissions, COOP, HSTS) from
  // `src/proxy.ts`. Its matcher skips static files, so these cover `_next/static`, `_next/image` and images;
  // HSTS must match the proxy's value, or the browser flips between policies.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Strict-Transport-Security", value: HSTS },
        ],
      },
    ];
  },
  // Enable strict mode for better security
  reactStrictMode: true,
  // Disable X-Powered-By header
  poweredByHeader: false,
};

export default nextConfig;
