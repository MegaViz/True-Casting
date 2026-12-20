/** Support chat with the True Casting team (text only). Suspended accounts may use it to appeal. */
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { api, seg } from '@/api/client';
import { compactQuery, useCursorList } from '@/api/hooks';
import type { Page } from '@/api/types';

export type SupportCategory =
  'ACCOUNT' | 'PAYMENT' | 'VERIFICATION' | 'TECHNICAL' | 'APPEAL' | 'OTHER';
export type SupportStatus = 'OPEN' | 'WAITING_USER' | 'RESOLVED';

export interface SupportThread {
  id: string;
  category: SupportCategory;
  subject: string;
  status: SupportStatus;
  unread: number;
  lastMessageAt: string;
  resolvedAt: string | null;
  createdAt: string;
}

export interface SupportMessage {
  id: string;
  threadId: string;
  fromStaff: boolean;
  text: string;
  clientMsgId: string | null;
  createdAt: string;
}

interface MessagesPage {
  items: SupportMessage[];
  hasMore: boolean;
}

export const SUPPORT_CATEGORIES: { value: SupportCategory; label: string }[] = [
  { value: 'ACCOUNT', label: 'Account' },
  { value: 'PAYMENT', label: 'Payments and credits' },
  { value: 'VERIFICATION', label: 'Verification' },
  { value: 'TECHNICAL', label: 'Something is not working' },
  { value: 'OTHER', label: 'Something else' },
];

export const SUPPORT_STATUS_LABEL: Record<SupportStatus, string> = {
  OPEN: 'Waiting for our team',
  WAITING_USER: 'Replied',
  RESOLVED: 'Resolved',
};

export const supportKeys = {
  all: ['support'] as const,
  threads: ['support', 'threads'] as const,
  thread: (id: string) => ['support', 'thread', id] as const,
  messages: (id: string) => ['support', 'messages', id] as const,
};

export function useSupportThreads() {
  return useCursorList<SupportThread>(supportKeys.threads, (cursor) =>
    api.get<Page<SupportThread>>('/support/threads', { query: { cursor, limit: 25 } })
  );
}

export function useSupportThread(id: string) {
  return useQuery({
    queryKey: supportKeys.thread(id),
    queryFn: () => api.get<SupportThread>(`/support/threads/${seg(id)}`),
    enabled: Boolean(id),
  });
}

/** Pages arrive newest first; \`messages\` is oldest first. */
export function useSupportMessages(id: string) {
  const query = useInfiniteQuery<
    MessagesPage,
    Error,
    InfiniteData<MessagesPage, number | undefined>,
    readonly unknown[],
    number | undefined
  >({
    queryKey: supportKeys.messages(id),
    queryFn: ({ pageParam }) =>
      api.get<MessagesPage>(`/support/threads/${seg(id)}/messages`, {
        query: compactQuery({ before: pageParam, limit: 50 }),
      }),
    initialPageParam: undefined,
    getNextPageParam: (last) =>
      last.hasMore && last.items[0] ? Number(last.items[0].id) : undefined,
    enabled: Boolean(id),
  });
  const messages =
    query.data?.pages
      .slice()
      .reverse()
      .flatMap((page) => page.items) ?? [];
  return { ...query, messages };
}

export function useOpenSupportThread() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      category: SupportCategory;
      subject: string;
      text: string;
      clientMsgId: string;
    }) => api.post<SupportThread>('/support/threads', input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKeys.threads }),
    meta: { suppressErrorToast: true },
  });
}

export function useSendSupportMessage(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { text: string; clientMsgId: string }) =>
      api.post<SupportMessage>(`/support/threads/${seg(id)}/messages`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: supportKeys.messages(id) });
      void queryClient.invalidateQueries({ queryKey: supportKeys.threads });
    },
    meta: { suppressErrorToast: true },
  });
}

export function useMarkSupportRead(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<unknown>(`/support/threads/${seg(id)}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKeys.threads }),
    meta: { suppressErrorToast: true },
  });
}
