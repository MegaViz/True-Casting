"use client";

/**
 * App-wide TanStack Query provider. Defaults follow the web plan: 30 s
 * stale time for lists (catalog hooks override to 5 min), retries only for
 * transient failures, and mutation toasts driven by `meta` flags
 * (lib/shared/toast/mutation-meta.ts) with messages chosen by error code.
 */

import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useState } from "react";
import { errorMessage, isApiError, isRetryable } from "@/lib/api/errors";
import {
  showErrorToast,
  showSuccessToast,
  showWarningToast,
} from "@/lib/shared/toast/toast-api";
import "@/lib/shared/toast/mutation-meta";

const FallbackDevtools = () => null;

const ReactQueryDevtools =
  process.env.NODE_ENV === "development"
    ? dynamic(
        async () => {
          try {
            const mod = await import("@tanstack/react-query-devtools");
            return mod.ReactQueryDevtools ?? FallbackDevtools;
          } catch {
            return FallbackDevtools;
          }
        },
        { ssr: false },
      )
    : FallbackDevtools;

export function QueryProvider({ children }: { children: React.ReactNode }) {
  // One client per app lifetime (a module-level one would leak across SSR requests).
  const [queryClient] = useState(
    () =>
      new QueryClient({
        mutationCache: new MutationCache({
          onError: (error, _variables, _context, mutation) => {
            if (mutation.meta?.suppressErrorToast) return;
            const message = errorMessage(error);
            if (isApiError(error) && error.status >= 400 && error.status < 500)
              showWarningToast(message, { title: mutation.meta?.warningToast });
            else showErrorToast(message, { title: mutation.meta?.errorToast });
          },
          onSuccess: (data, variables, _context, mutation) => {
            if (mutation.meta?.suppressSuccessToast) return;
            const successToast = mutation.meta?.successToast;
            if (!successToast) return;
            const message =
              typeof successToast === "function"
                ? successToast(data, variables)
                : successToast;
            if (message) showSuccessToast(message);
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: 10 * 60_000,
            retry: (failureCount, error) =>
              isRetryable(error) && failureCount < 2,
            retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
            refetchOnWindowFocus: false,
            refetchOnReconnect: true,
          },
          mutations: { retry: false },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {process.env.NODE_ENV === "development" ? (
        <ReactQueryDevtools initialIsOpen={false} />
      ) : null}
    </QueryClientProvider>
  );
}
