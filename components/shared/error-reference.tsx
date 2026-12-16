"use client";

import { Check, Copy } from "@/components/ui/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface ErrorReferenceProps {
  /** Request id (or Next render digest) a person can quote to support. Renders nothing if absent. */
  reference?: string;
  className?: string;
}

/**
 * Small "Reference: xxxx" line with a copy button. The id is the only technical detail users
 * ever see; support uses it to find the exact server log lines.
 */
export function ErrorReference({ reference, className }: ErrorReferenceProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = useCallback(async () => {
    if (!reference) return;
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (permissions, insecure context); the id stays selectable text.
      setCopied(false);
    }
  }, [reference]);

  if (!reference) return null;

  return (
    <p
      className={cn(
        "flex items-center gap-1.5 text-xs text-muted-foreground",
        className,
      )}
    >
      <span>Reference:</span>
      <code className="select-all break-all font-mono text-[11px]">
        {reference}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Reference copied" : "Copy reference"}
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-xs text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1"
      >
        {copied ? (
          <Check className="h-3 w-3" aria-hidden="true" />
        ) : (
          <Copy className="h-3 w-3" aria-hidden="true" />
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? "Reference copied to clipboard" : ""}
      </span>
    </p>
  );
}
