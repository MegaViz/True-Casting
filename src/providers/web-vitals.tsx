"use client";

import { useReportWebVitals } from "next/web-vitals";

type ReportWebVitalsCallback = Parameters<typeof useReportWebVitals>[0];
type WebVitalMetricName = "LCP" | "INP" | "CLS" | "FCP" | "TTFB";

const TRACKED_VITALS = new Set<WebVitalMetricName>([
  "LCP",
  "INP",
  "CLS",
  "FCP",
  "TTFB",
]);

const UUID_OR_ID_SEGMENT =
  /^([0-9a-f]{8}-[0-9a-f-]{27}|c[a-z0-9]{20,}|[0-9]{4,}|[a-z0-9]{20,})$/i;

/** Replaces dynamic IDs, handles, and slugs so route labels stay low-cardinality and PII-free. */
export function normalizeVitalRoute(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0]?.startsWith("@")) return "/@:handle";
  if (parts[0] === "u" && parts.length >= 2) return "/u/:handle";
  if (parts[0] === "c" && parts.length >= 2) return "/c/:handle";
  if (parts[0] === "l" && parts.length >= 2) return "/l/:slug";
  const normalized = parts.map((segment, index) => {
    if (UUID_OR_ID_SEGMENT.test(segment)) return ":id";
    if (
      index > 0 &&
      (parts[index - 1] === "chat" ||
        parts[index - 1] === "listings" ||
        parts[index - 1] === "applications" ||
        parts[index - 1] === "shortlists" ||
        parts[index - 1] === "talent" ||
        parts[index - 1] === "users")
    ) {
      return segment === "edit" || segment === "new" || segment === "applicants"
        ? segment
        : ":id";
    }
    return segment;
  });
  return `/${normalized.join("/")}`.slice(0, 120);
}

const handleWebVitals: ReportWebVitalsCallback = (metric) => {
  if (!TRACKED_VITALS.has(metric.name as WebVitalMetricName)) return;
  if (typeof window === "undefined") return;
  const route = normalizeVitalRoute(window.location.pathname);
  const payload = JSON.stringify({
    name: metric.name,
    value: metric.value,
    rating: metric.rating,
    route,
  });
  void fetch("/api/v1/telemetry/web-vitals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => undefined);
};

export function WebVitalsReporter() {
  useReportWebVitals(handleWebVitals);
  return null;
}
