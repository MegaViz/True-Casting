"use client";

// Next.js route error boundary: renders the shared full-screen error UI.
import { RouteError } from "@/components/common/route-error";

export default function Error(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError {...props} fullScreen showHome />;
}
