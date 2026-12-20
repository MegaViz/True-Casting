import { type InfiniteData, type QueryKey, useInfiniteQuery } from '@tanstack/react-query';

import type { Page } from '@/api/types';

/** Cursor-paged list as an infinite query; `items` flattens the pages. */
export function useCursorList<T, P extends Page<T> = Page<T>>(
  queryKey: QueryKey,
  fetchPage: (cursor: string | undefined) => Promise<P>,
  options?: { enabled?: boolean; refetchInterval?: number | false; staleTime?: number }
) {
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
    refetchInterval: options?.refetchInterval,
    staleTime: options?.staleTime,
  });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const firstPage = query.data?.pages[0];
  const loadMore = () => {
    if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
  };
  return { ...query, items, firstPage, loadMore };
}

/** Drops empty values so query keys and URLs stay stable. */
export function compactQuery<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined && v !== null && v !== '')
  ) as Partial<T>;
}
