"use client";

import dynamic from "next/dynamic";

export const WebVitalsLazy = dynamic(
  () =>
    import("@/components/providers/web-vitals").then(
      (mod) => mod.WebVitalsReporter,
    ),
  { ssr: false },
);
