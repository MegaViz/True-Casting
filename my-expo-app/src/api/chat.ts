/** Chat threads, messages (REST is the source of truth), agreed terms and unlocks. */
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { api, seg } from '@/api/client';
import { useCursorList } from '@/api/hooks';
import { keys } from '@/api/keys';
import type {
  AgreedTerms,
  AgreedTermsInput,
  ChatMessage,
  ChatThread,
  Items,
  ListingType,
  MediaView,
  Page,
} from '@/api/types';

export interface MessagesPage {
  items: ChatMessage[];
  hasMore: boolean;
}

export type MessagesData = InfiniteData<MessagesPage, number | undefined>;

export function useThreads(enabled = true) {
  return useCursorList<ChatThread>(
    keys.chat.threads,
    (cursor) => api.get<Page<ChatThread>>('/chat/threads', { query: { cursor, limit: 30 } }),
    { enabled }
  );
}

export function useThread(id: string | undefined) {
  return useQuery({
    queryKey: keys.chat.thread(id ?? ''),
    queryFn: () => api.get<ChatThread>(`/chat/threads/${seg(id ?? '')}`),
    enabled: Boolean(id),
  });
}

/** Pages go newest → oldest; `before` is the oldest loaded message id. */
export function useMessages(threadId: string | undefined) {
  return useInfiniteQuery<
    MessagesPage,
    Error,
    MessagesData,
    readonly unknown[],
    number | undefined
  >({
    queryKey: keys.chat.messages(threadId ?? ''),
    queryFn: ({ pageParam }) =>
      api.get<MessagesPage>(`/chat/threads/${seg(threadId ?? '')}/messages`, {
        query: { before: pageParam, limit: 50 },
      }),
    initialPageParam: undefined,
    getNextPageParam: (last) =>
      last.hasMore && last.items[0] ? Number(last.items[0].id) : undefined,
    enabled: Boolean(threadId),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/** Chronological, de-duplicated by id. */
export function flattenMessages(data: MessagesData | undefined): ChatMessage[] {
  if (!data) return [];
  const seen = new Set<string>();
  const out: ChatMessage[] = [];
  for (const page of data.pages) {
    for (const message of page.items) {
      if (seen.has(message.id)) continue;
      seen.add(message.id);
      out.push(message);
    }
  }
  return out.sort((a, b) => Number(a.id) - Number(b.id));
}

const sameMessage = (a: ChatMessage, b: ChatMessage) =>
  a.id === b.id || (b.clientMsgId !== null && a.clientMsgId === b.clientMsgId);

/** Inserts or replaces a message in the newest page (realtime, REST send, resync). */
export function upsertMessage(data: MessagesData | undefined, message: ChatMessage): MessagesData {
  const base: MessagesData = data ?? {
    pages: [{ items: [], hasMore: false }],
    pageParams: [undefined],
  };
  const exists = base.pages.some((page) => page.items.some((item) => sameMessage(item, message)));
  if (exists) {
    return {
      ...base,
      pages: base.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => (sameMessage(item, message) ? message : item)),
      })),
    };
  }
  const [first, ...rest] = base.pages;
  return {
    ...base,
    pages: [
      { hasMore: first?.hasMore ?? false, items: [...(first?.items ?? []), message] },
      ...rest,
    ],
  };
}

/** Messages after the newest known id (reconnect resync). */
export function fetchMessagesAfter(threadId: string, afterId: number) {
  return api.get<MessagesPage>(`/chat/threads/${seg(threadId)}/messages`, {
    query: { after: afterId, limit: 100 },
  });
}

/** REST fallback of the socket `message.send` (idempotent by clientMsgId). */
export function sendMessageRest(
  threadId: string,
  input:
    | { clientMsgId: string; text: string }
    | { clientMsgId: string; ciphertext: string; epoch: number; deviceId: string }
) {
  return api.post<ChatMessage>(`/chat/threads/${seg(threadId)}/messages`, input, {
    idempotencyKey: input.clientMsgId,
  });
}

export function useMarkRead(threadId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    { threadId: string; unread: number },
    Error,
    number,
    { prevThreads?: InfiniteData<Page<ChatThread>, string | undefined> }
  >({
    mutationFn: (lastReadMessageId: number) =>
      api.post<{ threadId: string; unread: number }>(`/chat/threads/${seg(threadId)}/read`, {
        lastReadMessageId,
      }),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: keys.chat.threads });
      const prevThreads = queryClient.getQueryData<
        InfiniteData<Page<ChatThread>, string | undefined>
      >(keys.chat.threads);
      if (prevThreads) {
        queryClient.setQueryData<InfiniteData<Page<ChatThread>, string | undefined>>(
          keys.chat.threads,
          {
            ...prevThreads,
            pages: prevThreads.pages.map((page) => ({
              ...page,
              items: page.items.map((thread) =>
                thread.id === threadId ? { ...thread, unread: 0 } : thread
              ),
            })),
          }
        );
      }
      return { prevThreads };
    },
    onError: (_error, _vars, context) => {
      if (context?.prevThreads !== undefined) {
        queryClient.setQueryData(keys.chat.threads, context.prevThreads);
      }
    },
    onSuccess: (res) => {
      queryClient.setQueryData<InfiniteData<Page<ChatThread>, string | undefined>>(
        keys.chat.threads,
        (data) =>
          data
            ? {
                ...data,
                pages: data.pages.map((page) => ({
                  ...page,
                  items: page.items.map((thread) =>
                    thread.id === threadId ? { ...thread, unread: res.unread } : thread
                  ),
                })),
              }
            : data
      );
    },
    meta: { suppressErrorToast: true },
  });
}

export function useAgreedTerms(threadId: string | undefined) {
  return useQuery({
    queryKey: keys.chat.terms(threadId ?? ''),
    queryFn: () => api.get<Items<AgreedTerms>>(`/chat/threads/${seg(threadId ?? '')}/agreed-terms`),
    enabled: Boolean(threadId),
  });
}

export function useProposeTerms(threadId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AgreedTermsInput) =>
      api.post<AgreedTerms>(`/chat/threads/${seg(threadId)}/agreed-terms`, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.chat.terms(threadId) }),
    meta: { successToast: 'Terms sent to the talent' },
  });
}

export function useConfirmTerms(threadId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (termsId: string) => api.post<AgreedTerms>(`/agreed-terms/${seg(termsId)}/confirm`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.chat.terms(threadId) }),
    meta: { successToast: 'Terms confirmed' },
  });
}

export function useSharePostLink(threadId: string) {
  return useMutation({
    mutationFn: (url: string) =>
      api.post<ChatMessage>(`/chat/threads/${seg(threadId)}/post-link`, { url }),
    meta: { successToast: 'Post link shared' },
  });
}

export interface UnlockQuote {
  cost: number;
  kind: 'APPLICANT' | 'DIRECT';
  balance: number;
  threadId: string | null;
}

/** What opening this conversation costs now; an existing one is free. */
export function useUnlockQuote(listingId: string, talentId: string, enabled = true) {
  return useQuery({
    queryKey: ['chat', 'unlock-quote', listingId, talentId],
    queryFn: () => api.get<UnlockQuote>('/chat/unlock-quote', { query: { listingId, talentId } }),
    enabled: enabled && Boolean(listingId && talentId),
  });
}

export interface ChatLead {
  applicationId: string;
  talentId: string;
  name: string;
  photo: MediaView | null;
  listing: { id: string; title: string; type: ListingType };
  cost: number;
}

/** Shortlisted applicants without a conversation (company side). */
export function useChatLeads(enabled = true) {
  return useQuery({
    queryKey: [...keys.chat.threads, 'leads'],
    queryFn: async () => (await api.get<{ items: ChatLead[] }>('/chat/leads')).items,
    enabled,
  });
}

/**
 * Opens (or returns) the thread for a talent and listing. `expectedCost` is the
 * quoted price; a changed price is refused (UNLOCK_PRICE_CHANGED) before charging.
 */
export function useUnlockChat() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      listingId: string;
      talentId: string;
      idempotencyKey: string;
      expectedCost?: number;
    }) =>
      api.post<{ thread: ChatThread; charged: boolean }>(
        '/chat/unlock',
        {
          listingId: input.listingId,
          talentId: input.talentId,
          ...(input.expectedCost !== undefined ? { expectedCost: input.expectedCost } : {}),
        },
        { idempotencyKey: input.idempotencyKey }
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.chat.threads });
      void queryClient.invalidateQueries({ queryKey: keys.wallet });
    },
    meta: { suppressErrorToast: true },
  });
}
