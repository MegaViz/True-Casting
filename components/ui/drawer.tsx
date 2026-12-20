"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as React from "react";
import { ArrowLeft, X } from "@/components/ui/icons";

import { cn } from "@/lib/utils";

const RightDrawer = DialogPrimitive.Root;
const RightDrawerTrigger = DialogPrimitive.Trigger;
const RightDrawerClose = DialogPrimitive.Close;

type DrawerSize = "md" | "lg" | "xl";

const SIZE_CLASSES: Record<DrawerSize, string> = {
  md: "sm:max-w-[480px]",
  lg: "sm:max-w-[580px]",
  xl: "sm:max-w-[720px]",
};

interface RightDrawerContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** Accessible title announced to screen readers. */
  title: string;
  /** Accessible description (optional). */
  description?: string;
  /** Drawer width preset on viewports >= sm. Defaults to "lg" (580px). */
  size?: DrawerSize;
  /** Custom back handler; defaults to closing the drawer. */
  onBack?: () => void;
  /** Label shown next to the back chevron. Defaults to "Back". */
  backLabel?: string;
  /** Optional small brand/context wordmark centered in the top chrome. Defaults to "TRUE CASTING". */
  brandLabel?: string;
  /** Optional custom actions on the right next to close. */
  topRight?: React.ReactNode;
  /** Optional sticky footer pinned below the scroll container. */
  footer?: React.ReactNode;
}

const RightDrawerContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  RightDrawerContentProps
>(
  (
    {
      className,
      children,
      title,
      description,
      size = "lg",
      onBack,
      backLabel = "Back",
      brandLabel = "TRUE CASTING",
      topRight,
      footer,
      ...props
    },
    ref,
  ) => {
    return (
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[6px] dialog-overlay-animated" />
        <DialogPrimitive.Content
          ref={ref}
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex h-dvh w-full flex-col border-l border-border bg-card text-foreground shadow-[-16px_0_48px_-12px_rgba(11,15,20,0.28)] dark:shadow-[-16px_0_48px_-12px_rgba(0,0,0,0.8)] focus:outline-none animate-[slide-in-right_240ms_cubic-bezier(0.22,1,0.36,1)]",
            SIZE_CLASSES[size],
            className,
          )}
          {...props}
        >
          <DialogPrimitive.Title className="sr-only">
            {title}
          </DialogPrimitive.Title>
          {description ? (
            <DialogPrimitive.Description className="sr-only">
              {description}
            </DialogPrimitive.Description>
          ) : (
            <DialogPrimitive.Description className="sr-only">
              {title}
            </DialogPrimitive.Description>
          )}

          {/* Top drawer chrome matching PDFs: "< Back" | "TRUE CASTING" | "×" */}
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-border/80 bg-card/95 px-4 backdrop-blur-xs">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                <span>{backLabel}</span>
              </button>
            ) : (
              <DialogPrimitive.Close className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                <span>{backLabel}</span>
              </DialogPrimitive.Close>
            )}

            <span className="font-mono text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
              {brandLabel}
            </span>

            <div className="flex items-center gap-1">
              {topRight}
              <DialogPrimitive.Close
                className="inline-flex h-11 w-11 items-center justify-center rounded-md sm:h-7 sm:w-7 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label="Close drawer"
              >
                <X className="h-4 w-4" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>

          {footer && (
            <div className="shrink-0 border-t border-border/80 bg-card px-5 py-3.5">
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    );
  },
);
RightDrawerContent.displayName = "RightDrawerContent";

export {
  RightDrawer,
  RightDrawerClose,
  RightDrawerContent,
  RightDrawerTrigger,
};
