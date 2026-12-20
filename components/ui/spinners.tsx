/**
 * @fileoverview Reusable loading spinner component offering multiple animation variants (dots, pulse, bars, ring) and sizes.
 */

"use client";

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

/** Variant matrix for spinner animation aesthetics, dimensions, and speed durations. */
const spinnerVariants = cva("inline-block", {
  variants: {
    variant: {
      default: "modern-spinner modern-spinner-solid",
      dots: "flex space-x-1",
      pulse: "rounded-full bg-current/30 animate-pulse",
      bars: "flex space-x-1",
      ring: "modern-spinner modern-spinner-solid",
      gradient: "modern-spinner",
      brand: "modern-spinner modern-spinner-solid",
      linear: "modern-spinner",
    },
    size: {
      xs: "w-3 h-3 border-[1.5px]",
      sm: "w-4 h-4 border-2",
      md: "w-5 h-5 border-2",
      lg: "w-6 h-6 border-[2.5px]",
      xl: "w-8 h-8 border-[3px]",
      "linear-sm": "w-12 h-[2px]",
      "linear-md": "w-20 h-[2px]",
      "linear-lg": "w-32 h-[3px]",
    },
    speed: {
      slow: "[animation-duration:1.5s]",
      normal: "[animation-duration:1s]",
      fast: "[animation-duration:0.6s]",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "md",
    speed: "normal",
  },
});

export interface SpinnerProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof spinnerVariants> {
  /** Show loading text */
  text?: string;
  /** Center the spinner */
  centered?: boolean;
}

/** Animated loader indicator displaying spinners, pulse dots, or linear bars. */
const Spinner = React.forwardRef<HTMLDivElement, SpinnerProps>(
  ({ className, variant, size, speed, text, centered, ...props }, ref) => {
    const renderSpinner = () => {
      switch (variant) {
        case "dots":
          return (
            <div className={cn("flex space-x-1", className)}>
              <div
                className={cn(
                  "rounded-full bg-current animate-bounce will-change-transform",
                  size,
                )}
                style={{ animationDelay: "0ms" }}
              />
              <div
                className={cn(
                  "rounded-full bg-current animate-bounce will-change-transform",
                  size,
                )}
                style={{ animationDelay: "150ms" }}
              />
              <div
                className={cn(
                  "rounded-full bg-current animate-bounce will-change-transform",
                  size,
                )}
                style={{ animationDelay: "300ms" }}
              />
            </div>
          );
        case "bars":
          return (
            <div className={cn("flex space-x-1", className)}>
              <div
                className={cn(
                  "bg-current animate-pulse will-change-transform",
                  size === "xs"
                    ? "w-1 h-3"
                    : size === "sm"
                      ? "w-1 h-4"
                      : size === "md"
                        ? "w-1 h-6"
                        : size === "lg"
                          ? "w-2 h-8"
                          : "w-2 h-12",
                )}
                style={{ animationDelay: "0ms" }}
              />
              <div
                className={cn(
                  "bg-current animate-pulse will-change-transform",
                  size === "xs"
                    ? "w-1 h-3"
                    : size === "sm"
                      ? "w-1 h-4"
                      : size === "md"
                        ? "w-1 h-6"
                        : size === "lg"
                          ? "w-2 h-8"
                          : "w-2 h-12",
                )}
                style={{ animationDelay: "150ms" }}
              />
              <div
                className={cn(
                  "bg-current animate-pulse will-change-transform",
                  size === "xs"
                    ? "w-1 h-3"
                    : size === "sm"
                      ? "w-1 h-4"
                      : size === "md"
                        ? "w-1 h-6"
                        : size === "lg"
                          ? "w-2 h-8"
                          : "w-2 h-12",
                )}
                style={{ animationDelay: "300ms" }}
              />
            </div>
          );
        case "pulse":
          return (
            <div
              className={cn(
                spinnerVariants({ variant, size, speed }),
                "animate-pulse",
                className,
              )}
            />
          );
        case "linear":
          return (
            <div
              className={cn(
                spinnerVariants({ variant: "default", size, speed }),
                className,
              )}
            />
          );
        case "gradient":
          return (
            <div
              className={cn(
                spinnerVariants({ variant, size, speed }),
                className,
              )}
            />
          );
        default:
          return (
            <div
              className={cn(
                spinnerVariants({ variant, size, speed }),
                className,
              )}
            />
          );
      }
    };

    const content = (
      <div
        className={cn("flex items-center gap-2", centered && "justify-center")}
      >
        {renderSpinner()}
        {text && (
          <span className="text-sm text-muted-foreground animate-pulse">
            {text}
          </span>
        )}
      </div>
    );

    if (centered) {
      return (
        <div
          ref={ref}
          className={cn(
            "flex items-center justify-center w-full h-full",
            className,
          )}
          {...props}
        >
          {content}
        </div>
      );
    }

    return (
      <div ref={ref} className={className} {...props}>
        {content}
      </div>
    );
  },
);
Spinner.displayName = "Spinner";

export { Spinner, spinnerVariants };
