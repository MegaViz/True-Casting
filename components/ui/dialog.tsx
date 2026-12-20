/**
 * @fileoverview Modal dialog component built on Radix Dialog with automatic header/footer slot segregation and mobile bottom-sheet styling.
 */

"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as React from "react";
import { DialogActions } from "@/components/ui/dialog-actions";
import { X } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/** Root dialog controller managing open and active states. */
const Dialog = DialogPrimitive.Root;

/** Button or element opening the modal dialog. */
const DialogTrigger = DialogPrimitive.Trigger;

/** Portals modal overlay and dialog card to body. */
const DialogPortal = DialogPrimitive.Portal;

/** Explicit trigger closing the modal dialog. */
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    className={cn(
      "fixed inset-0 z-50 bg-black/55 backdrop-blur-[10px] dialog-overlay-animated duration-300 ease-[cubic-bezier(0.25,1,0.5,1)]",
      className,
    )}
    {...props}
    ref={ref}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/** Centered modal dialog viewport with mobile bottom-sheet docking and auto-pinned headers. */
const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => {
  // Separate header and footer so header stays pinned with close button while body scrolls.
  const childrenArray = React.Children.toArray(children);
  const header = childrenArray.find((child: React.ReactNode) => {
    if (!React.isValidElement(child)) return false;
    const type = child.type as { displayName?: string };
    return type?.displayName === "DialogHeader";
  });
  const footer = childrenArray.find((child: React.ReactNode) => {
    if (!React.isValidElement(child)) return false;
    const type = child.type as { displayName?: string };
    return type?.displayName === "DialogFooter";
  });
  const content = childrenArray.filter((child: React.ReactNode) => {
    if (!React.isValidElement(child)) return true;
    const type = child.type as { displayName?: string };
    return (
      type?.displayName !== "DialogHeader" &&
      type?.displayName !== "DialogFooter"
    );
  });

  const hasContent = content.some(
    (child) =>
      child !== null && child !== undefined && typeof child !== "boolean",
  );

  // Strip ad-hoc max-height/overflow overrides so the bottom-sheet container bounds are preserved.
  const cleanClassName = className
    ? className
        .replace(/\bmax-h-\[[^\]]+\]/g, "")
        .replace(/\bmax-h-\w+\b/g, "")
        .replace(/\boverflow-y-(auto|scroll|hidden)\b/g, "")
        .replace(/\boverflow-(auto|scroll|hidden)\b/g, "")
    : "";

  const isCustomLayout =
    className &&
    (className.includes("overflow-hidden") ||
      className.includes("flex-col") ||
      className.includes("p-0"));

  return (
    <DialogPortal>
      <DialogOverlay />
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-none">
        <DialogPrimitive.Content
          ref={ref}
          className={cn(
            "pointer-events-auto relative z-50 flex flex-col w-full max-w-full sm:max-w-lg h-auto max-h-[92dvh] sm:max-h-[85vh] rounded-t-lg rounded-b-none sm:rounded-lg border-t border-x sm:border border-border shadow-[0_24px_60px_-12px_rgba(11,15,20,0.22)] dark:shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] bg-background text-foreground pl-1 pr-1 pb-1 pt-2 sm:pt-3 overflow-hidden focus:outline-none dialog-content-animated duration-300 ease-[cubic-bezier(0.25,1,0.5,1)]",
            cleanClassName,
          )}
          {...props}
        >
          {header && (
            <div className="px-3 pb-3 pt-1 sm:px-4 sm:pb-3 pr-10 sm:pr-10 shrink-0">
              {header}
            </div>
          )}
          <div className="bg-card rounded-md p-2 sm:p-4 mx-1 mb-1 flex flex-col flex-1 min-h-0 overflow-hidden">
            {hasContent &&
              (isCustomLayout ? (
                <div className="flex-1 flex flex-col min-h-0 gap-4">
                  {content}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto pr-1 -mr-1 py-1 gap-4 flex flex-col min-h-0">
                  {content}
                </div>
              ))}
            {footer && (
              <div
                className={cn(
                  "shrink-0",
                  hasContent && "border-t border-border pt-3 mt-3",
                )}
              >
                {footer}
              </div>
            )}
          </div>
          <DialogPrimitive.Close className="absolute right-3 top-2 sm:right-4 sm:top-2.5 rounded-md opacity-50 ring-offset-background transition-opacity hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 p-1.5 focus:outline-none disabled:pointer-events-none max-sm:right-1 max-sm:top-1 max-sm:inline-flex max-sm:h-11 max-sm:w-11 max-sm:items-center max-sm:justify-center">
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </div>
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex flex-col space-y-1.5 text-left", className)}
    {...props}
  />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <DialogActions className={className} {...props} />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-sm font-semibold leading-none tracking-tight text-foreground",
      className,
    )}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-xs text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
