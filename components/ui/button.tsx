/**
 * @fileoverview Core button component featuring Spotlight brand styling, width-preserving loading states, and icon animations.
 */

"use client";

import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

/** Imperative handle exposed by animated icons (hover-triggered). */
interface IconAnimationHandle {
  startAnimation?: () => void;
  stopAnimation?: () => void;
}

/** CVA variant matrix for button aesthetics and semantic states and sizing. */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none motion-safe:active:scale-[0.985] relative overflow-hidden motion-safe:transition-[transform,background-image,background-color,border-color,color,box-shadow,opacity,filter] motion-safe:duration-150 motion-safe:ease-[var(--ease-out)]",
  {
    variants: {
      variant: {
        default:
          "border border-[#a9182c] bg-gradient-to-b from-[#e5334b] to-[#c41e35] text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_1px_2px_0_rgba(110,10,25,0.18),0_6px_16px_-8px_rgba(215,38,61,0.55)] hover:from-[#ee4258] hover:to-[#cf2440] hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.36),0_1px_2px_0_rgba(110,10,25,0.2),0_10px_24px_-10px_rgba(215,38,61,0.7)] active:from-[#c41e35] active:to-[#a9182c] dark:border-[#ff7083]/40 dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_8px_28px_-10px_rgba(255,92,112,0.6)] disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed",

        secondary:
          "border border-border-strong bg-surface text-foreground shadow-xs hover:bg-surface-raised disabled:opacity-50",

        destructive:
          "border border-red-700/80 bg-gradient-to-b from-red-600 to-red-700 text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.25),0_1px_2px_0_rgba(0,0,0,0.12)] hover:from-red-500 hover:to-red-600 hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.35),0_1px_2px_0_rgba(0,0,0,0.16)] active:from-red-700 active:to-red-800 disabled:opacity-50 disabled:shadow-none",

        outline:
          "border border-border-strong bg-transparent text-foreground hover:bg-hover disabled:opacity-50",

        ghost:
          "text-text-secondary hover:bg-hover hover:text-foreground active:bg-selected disabled:opacity-50",

        link: "text-link hover:text-link-hover underline-offset-4 hover:underline disabled:opacity-50",

        success:
          "border border-emerald-700/80 bg-gradient-to-b from-emerald-600 to-emerald-700 text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.25),0_1px_2px_0_rgba(0,0,0,0.12)] hover:from-emerald-500 hover:to-emerald-600 hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.35),0_1px_2px_0_rgba(0,0,0,0.16)] active:from-emerald-700 active:to-emerald-800 disabled:opacity-50 disabled:shadow-none",

        warning:
          "bg-warning text-white dark:text-ink hover:brightness-95 disabled:opacity-50",

        info: "bg-info text-white dark:text-ink hover:brightness-95 disabled:opacity-50",

        none: "",
      },

      size: {
        default: "h-control-md px-4 py-0 text-sm font-medium max-sm:min-h-11",
        sm: "h-control-sm px-3 text-xs font-medium max-sm:min-h-11",
        lg: "h-control-lg px-5 text-sm font-medium max-sm:min-h-11",
        xl: "h-11 px-6 text-sm font-medium",
        icon: "h-control-md w-9 max-sm:min-h-11 max-sm:min-w-11",
        "icon-sm": "h-control-sm w-8 max-sm:min-h-11 max-sm:min-w-11",
        "icon-lg": "h-control-lg w-10 max-sm:min-h-11 max-sm:min-w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
  loadingText?: string;
  loadingVariant?: "spinner" | "pulse" | "dots" | "shimmer" | "linear";
  showLoadingIcon?: boolean;
}

/**
 * Interactive button component with zero-layout-shift loading spinners, Radix Slot delegation, and hover triggers.
 */
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      loading = false,
      loadingText,
      loadingVariant = "spinner",
      showLoadingIcon = true,
      children,
      disabled,
      onMouseEnter,
      onMouseLeave,
      ...props
    },
    ref,
  ) => {
    const Comp = asChild ? Slot : "button";
    const isDisabled = disabled || loading;
    const iconRef = React.useRef<IconAnimationHandle | null>(null);

    const handleMouseEnter = (e: React.MouseEvent<HTMLButtonElement>) => {
      try {
        iconRef.current?.startAnimation?.();
      } catch {
        // Ignore animation calls prior to mount
      }
      onMouseEnter?.(e);
    };

    const handleMouseLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
      try {
        iconRef.current?.stopAnimation?.();
      } catch {
        // Ignore animation calls prior to mount
      }
      onMouseLeave?.(e);
    };

    // Don't show loading state for asChild components
    if (asChild) {
      return (
        <Comp
          className={cn(buttonVariants({ variant, size, className }))}
          ref={ref}
          disabled={isDisabled}
          onMouseEnter={onMouseEnter}
          onMouseLeave={onMouseLeave}
          {...props}
        >
          {children}
        </Comp>
      );
    }

    const childrenWithRefs = React.Children.map(children, (child) => {
      if (React.isValidElement(child) && typeof child.type !== "string") {
        return React.cloneElement(
          child as React.ReactElement<Record<string, unknown>>,
          {
            ref: (node: IconAnimationHandle | null) => {
              if (node?.startAnimation) {
                iconRef.current = node;
              }
              const origRef = (child as { ref?: React.Ref<unknown> }).ref;
              if (typeof origRef === "function") origRef(node);
              else if (origRef && typeof origRef === "object") {
                origRef.current = node;
              }
            },
          },
        );
      }
      return child;
    });

    const renderLoadingIndicator = () => {
      if (!showLoadingIcon) return null;

      switch (loadingVariant) {
        case "linear":
          return (
            <div className="modern-spinner modern-spinner-solid h-3.5 w-3.5" />
          );
        case "spinner":
          return (
            <div className="modern-spinner modern-spinner-solid h-3.5 w-3.5" />
          );
        case "pulse":
          return (
            <div className="h-1.5 w-1.5 rounded-full bg-current animate-pulse " />
          );
        case "dots":
          return (
            <div className="flex space-x-1 items-center">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-1 w-1 rounded-full bg-current animate-pulse"
                  style={{ animationDelay: `${i * 150}ms` }}
                />
              ))}
            </div>
          );
        case "shimmer":
          return (
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-current/10 to-transparent animate-bar-sweep" />
          );
        default:
          return (
            <div className="modern-spinner modern-spinner-solid h-3.5 w-3.5" />
          );
      }
    };

    return (
      <Comp
        className={cn(
          buttonVariants({ variant, size, className }),
          loading && "relative overflow-hidden",
          loading && loadingVariant === "shimmer" && "skeleton-container",
        )}
        ref={ref}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        {...props}
      >
        {/* Grid-stack keeps the label mounted (invisible) while loading so the
            button width never jumps when the spinner swaps in. */}
        <span className="col-start-1 row-start-1 grid place-items-center relative z-10">
          <span
            className={cn(
              "col-start-1 row-start-1 inline-flex items-center gap-2 transition-opacity duration-150 pb-[1px]",
              loading && "invisible",
            )}
            aria-hidden={loading || undefined}
          >
            {childrenWithRefs}
          </span>
          {loading && (
            <span className="col-start-1 row-start-1 inline-flex items-center gap-2 animate-fade-in pb-[1px]">
              {renderLoadingIndicator()}
              {loadingText && <span>{loadingText}</span>}
            </span>
          )}
        </span>

        {/* Loading overlay for shimmer effect */}
        {loading && loadingVariant === "shimmer" && (
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent skeleton-shimmer" />
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
