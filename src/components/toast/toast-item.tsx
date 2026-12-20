"use client";

/**
 * Single toast renderer. Action-less success/info/warning toasts render as a
 * compact pill; everything else renders as a rich card. forceMount keeps the
 * element alive so framer-motion (not Radix) owns the exit animation.
 */
import * as ToastPrimitives from "@radix-ui/react-toast";
import { m } from "framer-motion";
import {
  CompactToastContent,
  extractText,
  ToastContent,
} from "@/components/toast/toast-content";
import { X } from "@/components/ui/icons";
import { dismissToast } from "@/lib/shared/toast/toast-api";
import type { ToastAction, ToastRecord } from "@/lib/shared/toast/types";
import { cn } from "@/lib/utils";

function handleAction(action: ToastAction) {
  if (action.onClick) {
    action.onClick();
  }
  if (action.href) {
    window.open(action.href, "_blank", "noopener,noreferrer");
  }
}

const toastVariants = {
  initial: { opacity: 0, x: 20, y: 14, scale: 0.94 },
  animate: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    transition: {
      type: "spring" as const,
      stiffness: 420,
      damping: 32,
      mass: 0.85,
    },
  },
  exit: {
    opacity: 0,
    x: 24,
    scale: 0.94,
    transition: { duration: 0.2, ease: [0.4, 0, 1, 1] as const },
  },
};

const richTypeStyles = {
  success:
    "border-emerald-500/30 dark:border-emerald-500/35 ring-1 ring-emerald-500/10 shadow-lg shadow-black/5 dark:shadow-black/30",
  info: "border-blue-500/25 dark:border-blue-500/30 ring-1 ring-blue-500/10 shadow-lg shadow-black/5 dark:shadow-black/30",
  warning:
    "border-amber-500/25 dark:border-amber-500/30 ring-1 ring-amber-500/10 shadow-lg shadow-black/5 dark:shadow-black/30",
  error:
    "border-red-500/25 dark:border-red-500/30 ring-1 ring-red-500/10 shadow-lg shadow-black/5 dark:shadow-black/30",
  debug:
    "border-zinc-500/25 dark:border-zinc-500/30 shadow-lg shadow-black/5 dark:shadow-black/30",
};

const pillTypeStyles = {
  success:
    "border-emerald-500/30 dark:border-emerald-500/35 ring-1 ring-emerald-500/10 shadow-lg shadow-black/5 dark:shadow-black/30",
  info: "border-blue-500/25 dark:border-blue-500/30 ring-1 ring-blue-500/10 shadow-lg shadow-black/5 dark:shadow-black/30",
  warning:
    "border-amber-500/25 dark:border-amber-500/30 ring-1 ring-amber-500/10 shadow-lg shadow-black/5 dark:shadow-black/30",
};

function isCompactType(toast: ToastRecord): boolean {
  return (
    (toast.type === "success" ||
      toast.type === "info" ||
      toast.type === "warning") &&
    toast.actions.length === 0
  );
}

export function ToastItem({ toast }: { toast: ToastRecord }) {
  const compact = isCompactType(toast);

  return (
    <ToastPrimitives.Root
      asChild
      forceMount
      duration={toast.duration}
      onOpenChange={(open) => {
        // Radix auto-closes after duration/swipe; route that into the store.
        if (!open) {
          dismissToast(toast.id);
        }
      }}
    >
      {compact ? (
        <m.li
          layout
          variants={toastVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          style={{ willChange: "transform, opacity" }}
          className={cn(
            "group relative pointer-events-auto flex w-fit max-w-[340px] items-center gap-2 overflow-hidden rounded-full border bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md py-2 px-3.5 select-none",
            pillTypeStyles[toast.type as keyof typeof pillTypeStyles] ??
              "border-border shadow-lg shadow-black/5",
          )}
        >
          <CompactToastContent toast={toast} />
          {toast.dismissible && (
            <ToastPrimitives.Close asChild>
              <button
                type="button"
                className="ml-1 rounded-full p-0.5 opacity-0 transition-all group-hover:opacity-60 hover:!opacity-100 text-zinc-400 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                aria-label="Dismiss"
              >
                <X className="h-3 w-3" />
              </button>
            </ToastPrimitives.Close>
          )}
        </m.li>
      ) : (
        <m.li
          layout
          variants={toastVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          style={{
            willChange: "transform, opacity",
          }}
          className={cn(
            "group relative pointer-events-auto flex w-full max-w-[388px] flex-col gap-3 overflow-hidden rounded-xl border bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md p-3.5 transition-colors select-none text-foreground",
            richTypeStyles[toast.type] ??
              "border-border shadow-lg shadow-black/5",
          )}
        >
          <div
            className={cn(
              "flex gap-3",
              toast.description || extractText(toast.payload).description
                ? "items-start"
                : "items-center",
            )}
          >
            <div className="flex-1">
              <ToastContent toast={toast} />
            </div>

            {toast.dismissible && (
              <ToastPrimitives.Close asChild>
                <button
                  type="button"
                  className="rounded-full p-1 opacity-60 transition-all hover:opacity-100 text-zinc-400 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10"
                  aria-label="Dismiss"
                >
                  <X className="h-4 w-4" />
                </button>
              </ToastPrimitives.Close>
            )}
          </div>

          {toast.actions.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {toast.actions.map((action) => (
                <ToastPrimitives.Action
                  key={action.id ?? action.label}
                  asChild
                  altText={action.altText ?? action.label}
                >
                  <button
                    type="button"
                    className="rounded-lg bg-zinc-50 dark:bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors border border-zinc-200 dark:border-white/10"
                    onClick={() => {
                      handleAction(action);
                      if (action.closeOnClick !== false) {
                        dismissToast(toast.id);
                      }
                    }}
                  >
                    {action.label}
                  </button>
                </ToastPrimitives.Action>
              ))}
            </div>
          )}
        </m.li>
      )}
    </ToastPrimitives.Root>
  );
}
