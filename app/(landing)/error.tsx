"use client";

/** Error boundary for marketing pages; full-screen variant outside the landing chrome. */
import { RouteError } from "@/components/shared/route-error";

export default function Error(props: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError {...props} inShell showHome />;
}
