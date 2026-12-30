"use client";

/**
 * Skeleton primitives: shimmer placeholder blocks plus the form and
 * centered-loader compositions. All are aria-hidden.
 */
import * as React from "react";
import { cn } from "@/lib/utils";

type SkeletonProps = React.HTMLAttributes<HTMLDivElement> & {
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  height?: string;
  rounded?: "none" | "sm" | "md" | "lg" | "xl" | "full";
  delay?: number;
};

const sizeClass: Record<NonNullable<SkeletonProps["size"]>, string> = {
  xs: "h-3",
  sm: "h-4",
  md: "h-6",
  lg: "h-8",
  xl: "h-12",
};

const roundedClass: Record<NonNullable<SkeletonProps["rounded"]>, string> = {
  none: "rounded-none",
  sm: "rounded-sm",
  md: "rounded-md",
  lg: "rounded-lg",
  xl: "rounded-xl",
  full: "rounded-full",
};

export const Skeleton = React.forwardRef<HTMLDivElement, SkeletonProps>(
  (
    { className, size, height, rounded = "md", delay, style, ...props },
    ref,
  ) => (
    <div
      ref={ref}
      className={cn(
        "skeleton",
        size && sizeClass[size],
        height,
        roundedClass[rounded],
        className,
      )}
      style={
        {
          // Read by the shimmer animation in src/styles/components.css to stagger starts.
          "--skeleton-delay": delay ? `${delay}ms` : undefined,
          ...style,
        } as React.CSSProperties
      }
      aria-hidden="true"
      {...props}
    />
  ),
);
Skeleton.displayName = "Skeleton";

type FormSkeletonProps = React.HTMLAttributes<HTMLDivElement> & {
  rows?: number;
  showActions?: boolean;
};

export const FormSkeleton = React.forwardRef<HTMLDivElement, FormSkeletonProps>(
  ({ className, rows = 4, showActions = true, ...props }, ref) => (
    <div ref={ref} className={cn("space-y-5", className)} {...props}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
      {showActions && (
        <div className="flex justify-end gap-2">
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-24" />
        </div>
      )}
    </div>
  ),
);
FormSkeleton.displayName = "FormSkeleton";

export function CenteredLoader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex min-h-[50vh] items-center justify-center p-6",
        className,
      )}
      {...props}
    >
      <div className="space-y-3">
        <Skeleton className="mx-auto size-12" rounded="full" />
        <Skeleton className="h-4 w-32" />
      </div>
    </div>
  );
}
