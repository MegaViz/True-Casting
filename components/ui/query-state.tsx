"use client";

/**
 * Loading / error / empty wrappers for query-driven sections, so every
 * screen handles the three states the same way.
 */
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  type EmptyIllustration,
  EmptyState,
} from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage, hasCode } from "@/lib/api/errors";

export function ErrorPanel({
  error,
  onRetry,
  title = "Could not load this",
}: {
  error: unknown;
  onRetry?: () => unknown;
  title?: string;
}) {
  const [retrying, setRetrying] = useState(false);
  const notFound = hasCode(
    error,
    "NOT_FOUND",
    "LISTING_NOT_FOUND",
    "APPLICATION_NOT_FOUND",
    "THREAD_NOT_FOUND",
    "TALENT_NOT_FOUND",
    "ORDER_NOT_FOUND",
  );
  return (
    <div
      role="alert"
      className="tc-surface-enter rounded-lg border border-border bg-card px-4 py-8 text-center"
    >
      <p className="text-sm font-semibold text-foreground">
        {notFound ? "Not found" : title}
      </p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        {notFound
          ? "It may have been removed, or you may not have access to it."
          : errorMessage(error)}
      </p>
      {onRetry && !notFound && (
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          loading={retrying}
          onClick={async () => {
            setRetrying(true);
            try {
              await Promise.resolve(onRetry());
            } finally {
              setRetrying(false);
            }
          }}
        >
          Try again
        </Button>
      )}
    </div>
  );
}

export function SectionSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div
      className="space-y-3"
      role="status"
      aria-busy="true"
      aria-label="Loading"
    >
      {Array.from({ length: rows }, (_v, i) => (
        <Skeleton
          key={`row-${i}`}
          delay={i * 55}
          className="h-16 w-full rounded-lg"
        />
      ))}
    </div>
  );
}

/** Renders loading, error or empty states, otherwise `children(data)`. */
export function QueryState<T>({
  query,
  children,
  isEmpty,
  empty,
  skeleton,
}: {
  query: {
    data: T | undefined;
    isLoading: boolean;
    error: unknown;
    refetch: () => unknown;
  };
  children: (data: T) => ReactNode;
  isEmpty?: (data: T) => boolean;
  empty?: {
    title: string;
    description?: ReactNode;
    action?: ReactNode;
    illustration?: EmptyIllustration;
  };
  skeleton?: ReactNode;
}) {
  if (query.isLoading) return <>{skeleton ?? <SectionSkeleton />}</>;
  if (query.error || query.data === undefined)
    return <ErrorPanel error={query.error} onRetry={() => query.refetch()} />;
  if (empty && isEmpty?.(query.data))
    return (
      <div className="tc-surface-enter rounded-lg border border-border bg-card">
        <EmptyState
          illustration={empty.illustration ?? "records"}
          title={empty.title}
          description={empty.description}
          action={empty.action}
        />
      </div>
    );
  return <div className="tc-surface-enter">{children(query.data)}</div>;
}
