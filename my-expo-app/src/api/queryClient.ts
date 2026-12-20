import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { MutationCache, QueryClient } from '@tanstack/react-query';

import i18n from '@/i18n';
import { storage } from '@/lib/storage';
import { toast } from '@/state/toast';
import { errorMessage, isRetryable } from '@/api/errors';

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: {
      /** Toast after success (English source string, translated here). */
      successToast?: string | ((data: unknown, variables: unknown) => string);
      /** The screen explains the error itself. */
      suppressErrorToast?: boolean;
    };
  }
}

export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSuccess: (data, variables, _context, mutation) => {
      const message = mutation.options.meta?.successToast;
      if (!message) return;
      toast.success(i18n.t(typeof message === 'function' ? message(data, variables) : message));
    },
    onError: (error, _variables, _context, mutation) => {
      if (mutation.options.meta?.suppressErrorToast) return;
      toast.error(errorMessage(error));
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 24 * 60 * 60 * 1000,
      retry: (failureCount, error) => isRetryable(error) && failureCount < 2,
      refetchOnWindowFocus: false,
    },
    mutations: { retry: false },
  },
});

/**
 * Persisted cache so the app opens with content offline (feeds, profile,
 * applications, threads). Stored in MMKV, cleared on sign-out.
 */
export const queryPersister = createSyncStoragePersister({
  storage: {
    getItem: (key) => storage.getString(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => {
      storage.remove(key);
    },
  },
  key: 'query-cache',
  // Every write serialises the whole cache on the JS thread, so write rarely...
  throttleTime: 8000,
  serialize: (client) => JSON.stringify(trimInfinitePages(client)),
});

/** Infinite queries persist only their first page; the rest is refetched on open. */
export function trimInfinitePages<T extends { clientState: { queries: PersistedQuery[] } }>(
  client: T
): T {
  return {
    ...client,
    clientState: {
      ...client.clientState,
      queries: client.clientState.queries.map((query) => {
        const data = query.state.data as { pages?: unknown[]; pageParams?: unknown[] } | undefined;
        if (!data?.pages || data.pages.length <= 1) return query;
        return {
          ...query,
          state: {
            ...query.state,
            data: { pages: data.pages.slice(0, 1), pageParams: data.pageParams?.slice(0, 1) },
          },
        };
      }),
    },
  };
}

interface PersistedQuery {
  state: { data?: unknown };
}

/** Only these roots are persisted (no KYC, sessions or billing detail). */
const PERSISTED_ROOTS = new Set([
  'me',
  'catalog',
  'app-config',
  'feed',
  'talent-me',
  'applications',
  'chat',
  'notifications',
  'company-me',
  'listings',
  'wallet',
]);

export function shouldPersistQuery(queryKey: readonly unknown[], hasError: boolean) {
  if (hasError) return false;
  const [root, kind] = queryKey;
  // Chat history is refetched by `after` cursor; persisting it only grows the cache.
  if (root === 'chat' && kind === 'messages') return false;
  return typeof root === 'string' && PERSISTED_ROOTS.has(root);
}
