/**
 * Small helpers shared by the domain hook modules.
 */
import {
  type InfiniteData,
  keepPreviousData,
  type QueryKey,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Page } from "@/lib/api/types";

function mergeFirstPage<T, P extends Page<T>>(
  existing: InfiniteData<P, string | undefined> | undefined,
  freshFirst: P,
): InfiniteData<P, string | undefined> {
  if (!existing || existing.pages.length <= 1) {
    return {
      pages: [freshFirst],
      pageParams: [undefined],
    };
  }
  const seenIds = new Set<unknown>();
  for (const item of freshFirst.items) {
    const id = (item as { id?: unknown } | null)?.id;
    if (id !== undefined) seenIds.add(id);
  }
  const restPages = existing.pages.slice(1).map((page) => {
    if (seenIds.size === 0) return page;
    return {
      ...page,
      items: page.items.filter((item) => {
        const id = (item as { id?: unknown } | null)?.id;
        return id === undefined || !seenIds.has(id);
      }),
    };
  });
  return {
    pages: [freshFirst, ...restPages],
    pageParams: existing.pageParams,
  };
}

/** Cursor-paged list as an infinite query; `items` flattens the pages. */
export function useCursorList<T, P extends Page<T> = Page<T>>(
  queryKey: QueryKey,
  fetchPage: (cursor: string | undefined) => Promise<P>,
  options?: { enabled?: boolean; refetchInterval?: number | false },
) {
  const queryClient = useQueryClient();
  const fetchPageRef = useRef(fetchPage);
  fetchPageRef.current = fetchPage;

  const query = useInfiniteQuery<
    P,
    Error,
    InfiniteData<P, string | undefined>,
    QueryKey,
    string | undefined
  >({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: options?.enabled,
    // A filter change keeps the old rows on screen instead of flashing an empty state.
    placeholderData: keepPreviousData,
  });

  // Poll only the first page (cursor=undefined) so scrolled lists never
  // refetch N pages sequentially on every interval (plan F-B7).
  const intervalMs =
    typeof options?.refetchInterval === "number" && options.refetchInterval > 0
      ? options.refetchInterval
      : false;
  const serializedKey = JSON.stringify(queryKey);
  // biome-ignore lint/correctness/useExhaustiveDependencies: serializedKey stands in for queryKey, which is a new array every render
  useEffect(() => {
    if (!intervalMs || options?.enabled === false) return;
    let active = true;
    const timer = setInterval(() => {
      if (!active || (typeof document !== "undefined" && document.hidden)) {
        return;
      }
      void fetchPageRef
        .current(undefined)
        .then((fresh) => {
          if (!active) return;
          queryClient.setQueryData<InfiniteData<P, string | undefined>>(
            queryKey,
            (existing) => mergeFirstPage(existing, fresh),
          );
        })
        .catch(() => undefined);
    }, intervalMs);
    return () => {
      active = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, options?.enabled, serializedKey, queryClient]);

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const firstPage = query.data?.pages[0];
  return { ...query, items, firstPage };
}

/** Tracks page index + rows-per-page and resets to page 0 when filters change. */
export function usePaginationState(resetKey: unknown, defaultPageSize = 25) {
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [pageIndex, setPageIndex] = useState(0);
  const serializedKey =
    typeof resetKey === "string" ? resetKey : JSON.stringify(resetKey);

  useEffect(() => {
    void serializedKey;
    void pageSize;
    setPageIndex(0);
  }, [serializedKey, pageSize]);

  return { pageIndex, setPageIndex, pageSize, setPageSize };
}

/** Maps a `useCursorList` infinite query to page-by-page slices + pagination props. */
export function useCursorPagination<T, P extends Page<T> = Page<T>>(
  query: ReturnType<typeof useCursorList<T, P>>,
  state: ReturnType<typeof usePaginationState>,
) {
  const { pageIndex, setPageIndex, pageSize, setPageSize } = state;
  const pages = query.data?.pages ?? [];
  const safeIndex =
    pages.length > 0 ? Math.min(pageIndex, pages.length - 1) : 0;
  const items = pages[safeIndex]?.items ?? [];
  const hasNextPage =
    safeIndex < pages.length - 1 || Boolean(query.hasNextPage);

  const onPageChange = useCallback(
    async (nextIndex: number) => {
      if (nextIndex < 0) return;
      if (nextIndex < pages.length) {
        setPageIndex(nextIndex);
        return;
      }
      if (query.hasNextPage && !query.isFetchingNextPage) {
        const res = await query.fetchNextPage();
        const nextPages = res.data?.pages ?? [];
        if (nextIndex < nextPages.length) {
          setPageIndex(nextIndex);
        }
      }
    },
    [pages.length, query, setPageIndex],
  );

  const onPageSizeChange = useCallback(
    (nextSize: number) => {
      setPageSize(nextSize);
      setPageIndex(0);
    },
    [setPageIndex, setPageSize],
  );

  return {
    items,
    pagination: {
      pageIndex: safeIndex,
      pageSize,
      hasNextPage,
      isFetchingNext: query.isFetchingNextPage,
      onPageChange,
      onPageSizeChange,
    },
  };
}

/** Every row of a cursor list, for exports. Stops at `max` rows. */
export async function fetchAllRows<T>(
  fetchPage: (cursor: string | undefined) => Promise<Page<T>>,
  max = 5000,
): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await fetchPage(cursor);
    rows.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && rows.length < max);
  return { rows: rows.slice(0, max), truncated: Boolean(cursor) };
}

/** Drops empty values so query keys and URLs stay stable. */
export function compactQuery<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, v]) => v !== undefined && v !== null && v !== "",
    ),
  ) as Partial<T>;
}
