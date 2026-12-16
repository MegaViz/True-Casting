/**
 * @fileoverview Accessible floating tooltip system based on Radix UI Tooltip with directional slide animations.
 */

"use client";

import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

import { cn } from "@/lib/utils";

// Set by TooltipProvider so Tooltip knows whether a provider is already above it.
const HasTooltipProvider = React.createContext(false);

/** Provider wrapping a section to coordinate tooltip hover delays. */
function TooltipProvider(
  props: React.ComponentProps<typeof TooltipPrimitive.Provider>,
) {
  return (
    <HasTooltipProvider.Provider value={true}>
      <TooltipPrimitive.Provider {...props} />
    </HasTooltipProvider.Provider>
  );
}

/**
 * Root tooltip state controller. Without an enclosing TooltipProvider it
 * supplies its own with the app defaults (150 ms delay, no skip window), which
 * is what the root layout's provider used to give every tooltip. Keeping the
 * provider here, not in the root layout, keeps Radix Tooltip and floating-ui
 * out of the first-load JavaScript of pages that show no tooltips.
 */
function Tooltip(props: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  const hasProvider = React.useContext(HasTooltipProvider);
  if (hasProvider) return <TooltipPrimitive.Root {...props} />;
  return (
    <TooltipPrimitive.Provider delayDuration={150} skipDelayDuration={0}>
      <TooltipPrimitive.Root {...props} />
    </TooltipPrimitive.Provider>
  );
}

/** Element triggering tooltip display on hover or focus. */
const TooltipTrigger = TooltipPrimitive.Trigger;

/** Floating tooltip content card rendered adjacent to the trigger. */
const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className, sideOffset = 4, ...props }, ref) => (
  <TooltipPrimitive.Content
    ref={ref}
    sideOffset={sideOffset}
    className={cn(
      "z-50 overflow-hidden rounded-sm border bg-foreground px-3 py-1.5 text-xs text-background shadow-lg max-w-[260px]",
      "data-[state=delayed-open]:animate-content-show data-[state=closed]:animate-content-hide",
      "motion-safe:data-[side=bottom]:slide-in-from-top-1 motion-safe:data-[side=left]:slide-in-from-right-1 motion-safe:data-[side=right]:slide-in-from-left-1 motion-safe:data-[side=top]:slide-in-from-bottom-1",
      className,
    )}
    {...props}
  />
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
