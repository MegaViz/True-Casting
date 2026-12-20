"use client";

/**
 * Per-type toast bodies. Error toasts deep-parse Axios/nested error payloads
 * and offer expandable technical details plus copy-debug-info (which bundles
 * the recent console-log buffer). Shared by the full and compact renderers.
 */
import { useMemo, useState } from "react";
import {
  Bug,
  CheckCircle2,
  CircleAlert,
  Copy,
  Info,
  TriangleAlert,
} from "@/components/ui/icons";
import {
  DEFAULT_API_ERROR_MESSAGE,
  extractApiErrorMessage,
} from "@/lib/api-error";
import type { ToastRecord } from "@/lib/shared/toast/types";
import { cn } from "@/lib/utils";

function safeStringify(value: unknown) {
  // JSON serializer that tolerates circular refs and stringifies Error
  // objects (name/message/stack/cause) instead of emitting `{}`.
  const seen = new WeakSet();
  return JSON.stringify(
    value,
    (_key, current) => {
      if (typeof current === "object" && current !== null) {
        if (seen.has(current as object)) {
          return "[Circular]";
        }
        seen.add(current as object);
      }

      if (current instanceof Error) {
        return {
          name: current.name,
          message: current.message,
          stack: current.stack,
          cause: current.cause,
        };
      }

      return current;
    },
    2,
  );
}

export function extractText(payload: unknown) {
  if (typeof payload === "string") {
    return { title: payload, description: "" };
  }

  if (payload && typeof payload === "object") {
    const source = payload as Record<string, unknown>;
    const title =
      typeof source.title === "string"
        ? source.title
        : typeof source.message === "string"
          ? source.message
          : typeof source.error === "string"
            ? source.error
            : "";
    const description =
      typeof source.description === "string" ? source.description : "";
    return { title, description };
  }

  return { title: "", description: "" };
}

function parseErrorPayload(payload: unknown) {
  if (payload instanceof Error) {
    return {
      name: payload.name,
      message: payload.message,
      stack: payload.stack,
      cause: payload.cause,
    };
  }

  if (payload && typeof payload === "object") {
    const source = payload as Record<string, unknown>;
    const nestedError = source.error;
    if (
      nestedError instanceof Error ||
      (nestedError && typeof nestedError === "object")
    ) {
      const nested = nestedError as {
        name?: string;
        stack?: string;
        cause?: unknown;
        details?: unknown;
        response?: { data?: unknown };
      };
      return {
        name: nested.name || (source.name as string) || "Error",
        message: extractApiErrorMessage(nestedError, DEFAULT_API_ERROR_MESSAGE),
        stack: nested.stack || (source.stack as string) || "",
        cause: nested.cause || source.cause,
        details: nested.details || source.details || nested.response?.data,
      };
    }

    return {
      name:
        typeof source.name === "string"
          ? source.name
          : typeof source.errorName === "string"
            ? source.errorName
            : "Error",
      message: extractApiErrorMessage(source, DEFAULT_API_ERROR_MESSAGE),
      stack: typeof source.stack === "string" ? source.stack : "",
      cause: source.cause,
      details: source.details,
    };
  }

  return {
    name: "Error",
    message: typeof payload === "string" ? payload : DEFAULT_API_ERROR_MESSAGE,
    stack: "",
    cause: null,
  };
}

function ToneIcon({ type }: { type: ToastRecord["type"] }) {
  const baseClass = "mt-0.5 h-5 w-5 shrink-0 transition-colors";
  if (type === "success") {
    return (
      <CheckCircle2
        className={cn(
          baseClass,
          "text-emerald-600 dark:text-emerald-400 fill-emerald-500/10 dark:fill-emerald-500/20",
        )}
        aria-hidden="true"
      />
    );
  }
  if (type === "warning") {
    return (
      <TriangleAlert
        className={cn(
          baseClass,
          "text-amber-600 dark:text-amber-400 fill-amber-500/10 dark:fill-amber-500/20",
        )}
        aria-hidden="true"
      />
    );
  }
  if (type === "error") {
    return (
      <CircleAlert
        className={cn(
          baseClass,
          "text-red-600 dark:text-red-400 fill-red-500/10 dark:fill-red-500/20",
        )}
        aria-hidden="true"
      />
    );
  }
  if (type === "debug") {
    return (
      <Bug
        className={cn(
          baseClass,
          "text-zinc-600 dark:text-zinc-400 fill-zinc-500/10 dark:fill-zinc-500/20",
        )}
        aria-hidden="true"
      />
    );
  }
  return (
    <Info
      className={cn(
        baseClass,
        "text-blue-600 dark:text-blue-400 fill-blue-500/10 dark:fill-blue-500/20",
      )}
      aria-hidden="true"
    />
  );
}

const SHOW_TECHNICAL_DETAILS = process.env.NODE_ENV !== "production";

function ErrorToastContent({ toast }: { toast: ToastRecord }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const parsedError = useMemo(
    () => parseErrorPayload(toast.payload),
    [toast.payload],
  );

  const handleCopy = async () => {
    const debugPayload = {
      createdAt: new Date(toast.createdAt).toISOString(),
      type: toast.type,
      error: parsedError,
      metadata: toast.metadata,
      rawPayload: toast.payload,
    };

    try {
      await navigator.clipboard.writeText(safeStringify(debugPayload));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-3">
        <ToneIcon type={toast.type} />
        <div className="grid gap-1">
          <p className="text-sm font-semibold border-dashed">
            {toast.title || "That did not go through"}
          </p>
          <p className="text-xs opacity-90 leading-relaxed">
            {toast.description || parsedError.message}
          </p>
        </div>
      </div>
      <div className="mt-1 flex gap-2 pl-8">
        {/* Stack traces are for developers; users get "Copy Info" for support. */}
        {SHOW_TECHNICAL_DETAILS ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-sm border border-black/10 dark:border-white/10 bg-black/5 dark:bg-white/5 px-2 py-1 text-[10px] font-medium hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? "Hide details" : "Technical details"}
          </button>
        ) : null}
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-sm border border-black/10 dark:border-white/10 bg-black/5 dark:bg-white/5 px-2 py-1 text-[10px] font-medium hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
          onClick={handleCopy}
        >
          <Copy className="h-3 w-3" aria-hidden="true" />
          {copied ? "Copied" : "Copy Info"}
        </button>
      </div>
      {SHOW_TECHNICAL_DETAILS && expanded ? (
        <div
          className="mt-2 rounded-lg bg-black/5 dark:bg-white/5 p-3 text-[10px] font-mono leading-relaxed overflow-hidden"
          aria-live="polite"
        >
          <div className="max-h-40 overflow-auto scrollbar-thin scrollbar-thumb-black/20 dark:scrollbar-thumb-white/20">
            {parsedError.cause ? (
              <p className="mb-2">
                <strong>Cause:</strong>{" "}
                {typeof parsedError.cause === "string"
                  ? parsedError.cause
                  : safeStringify(parsedError.cause)}
              </p>
            ) : null}
            {parsedError.details ? (
              <p className="mb-2">
                <strong>Details:</strong> {safeStringify(parsedError.details)}
              </p>
            ) : null}
            {parsedError.stack ? (
              <pre className="whitespace-pre-wrap break-all opacity-70">
                {parsedError.stack}
              </pre>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function DebugToastContent({ toast }: { toast: ToastRecord }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-3">
        <ToneIcon type={toast.type} />
        <div className="grid gap-1">
          <p className="text-sm font-semibold">
            {toast.title || "Debug Event"}
          </p>
          <p className="text-xs opacity-90">
            {toast.description || "A debug payload was captured."}
          </p>
        </div>
      </div>
      <pre className="mt-2 max-h-32 overflow-auto rounded-lg bg-black/10 dark:bg-white/10 p-2 text-[10px] font-mono whitespace-pre-wrap break-all scrollbar-thin scrollbar-thumb-white/20">
        {safeStringify(toast.payload)}
      </pre>
    </div>
  );
}

function WarningToastContent({ toast }: { toast: ToastRecord }) {
  // Re-use the same deep error extraction so that Axios errors from API calls
  // surface the actual backend message (e.g. "Logo file size cannot exceed 2MB")
  // rather than falling back to a generic string.
  const parsed = useMemo(
    () => parseErrorPayload(toast.payload),
    [toast.payload],
  );
  const title =
    toast.title || parsed.name !== "Error" ? toast.title || parsed.name : "";
  const message = toast.description || parsed.message;

  return (
    <div className={cn("flex gap-3", message ? "items-start" : "items-center")}>
      <ToneIcon type={toast.type} />
      <div className="grid gap-1">
        {title ? (
          <p className="text-sm font-semibold leading-none break-words">
            {title}
          </p>
        ) : null}
        <p
          className={cn(
            "leading-relaxed break-words",
            title ? "text-xs opacity-90" : "text-sm font-semibold",
          )}
        >
          {message}
        </p>
      </div>
    </div>
  );
}

function StandardToastContent({ toast }: { toast: ToastRecord }) {
  const extracted = extractText(toast.payload);
  const title = toast.title || extracted.title || toast.type.toUpperCase();
  const description = toast.description || extracted.description;

  return (
    <div
      className={cn("flex gap-3", description ? "items-start" : "items-center")}
    >
      <ToneIcon type={toast.type} />
      <div className="grid gap-1">
        <p className="text-sm font-semibold leading-none break-words">
          {title}
        </p>
        {description ? (
          <p className="text-xs opacity-90 leading-relaxed break-words">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function CompactToastContent({ toast }: { toast: ToastRecord }) {
  const extracted = extractText(toast.payload);
  const message =
    toast.title ||
    extracted.title ||
    (toast.type === "warning"
      ? parseErrorPayload(toast.payload).message
      : "") ||
    toast.type;

  return (
    <div className="flex items-center gap-2 min-w-0">
      <ToneIcon type={toast.type} />
      <span className="text-sm font-medium leading-none truncate text-foreground">
        {message}
      </span>
    </div>
  );
}

export function ToastContent({ toast }: { toast: ToastRecord }) {
  if (toast.type === "error") {
    return <ErrorToastContent toast={toast} />;
  }
  if (toast.type === "warning") {
    return <WarningToastContent toast={toast} />;
  }
  if (toast.type === "debug") {
    return <DebugToastContent toast={toast} />;
  }
  return <StandardToastContent toast={toast} />;
}
