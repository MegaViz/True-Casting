"use client";

/**
 * Error boundary body for a workspace surface (talent, company, admin). It renders inside the
 * surface layout, so the sidebar and header stay usable while one page fails.
 */
import { useEffect } from "react";
import { ErrorPanel } from "@/components/ui/query-state";

export function SegmentError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Page error:", error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-2xl py-10">
      <ErrorPanel
        error={error}
        onRetry={retry}
        title="This page could not be shown"
      />
    </div>
  );
}
