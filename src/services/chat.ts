/** Chat threads, messages (REST source of truth), agreed terms and unlocks. */
import {
  type InfiniteData,
  infiniteQueryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, seg } from "@/lib/api/client";
import { useCursorList } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import type {
  AgreedTerms,
  AgreedTermsInput,
  ChatMessage,
  ChatThread,
  Items,
  ListingType,
  MediaView,
  Page,
} from "@/lib/api/types";

export interface MessagesPage {
  items: ChatMessage[];
  hasMore: boolean;
}

export function useThreads() {
  return useCursorList<ChatThread>(keys.chat.threads, (cursor) =>
    api.get<Page<ChatThread>>("/chat/threads", {
      query: { cursor, limit: 30 },
    }),
  );
}

export interface ChatLead {
  applicationId: string;
  talentId: string;
  name: string;
  photo: MediaView | null;
  listing: { id: string; title: string; type: ListingType };
  cost: number;
}

/** Shortlisted applicants without a conversation yet (company side, MC-28). */
export function useChatLeads(enabled = true) {
  return useQuery({
    queryKey: [...keys.chat.threads, "leads"],
    queryFn: () => api.get<ChatLead[]>("/chat/leads"),
    enabled,
  });
}

export function useThread(id: string | undefined) {
  return useQuery({
    queryKey: keys.chat.thread(id ?? ""),
    queryFn: () => api.get<ChatThread>(`/chat/threads/${seg(id ?? "")}`),
    enabled: Boolean(id),
  });
}

const messagesOptions = (threadId: string | undefined) =>
  infiniteQueryOptions<
    MessagesPage,
    Error,
    InfiniteData<MessagesPage, number | undefined>,
    readonly unknown[],
    number | undefined
  >({
    queryKey: keys.chat.messages(threadId ?? ""),
    queryFn: ({ pageParam }) =>
      api.get<MessagesPage>(`/chat/threads/${seg(threadId ?? "")}/messages`, {
        query: { before: pageParam, limit: 50 },
      }),
    initialPageParam: undefined,
    getNextPageParam: (last) =>
      last.hasMore && last.items[0] ? Number(last.items[0].id) : undefined,
    enabled: Boolean(threadId),
    staleTime: Number.POSITIVE_INFINITY,
  });

/** Pages go newest → oldest; `before` is the oldest loaded message id. */
export function useMessages(threadId: string | undefined) {
  return useInfiniteQuery(messagesOptions(threadId));
}

/** Warms the first page of a thread (hover/focus on a thread row). */
export function usePrefetchMessages() {
  const queryClient = useQueryClient();
  return (threadId: string) =>
    void queryClient.prefetchInfiniteQuery(messagesOptions(threadId));
}

/** Chronological, de-duplicated by id and clientMsgId. */
export function flattenMessages(
  data: InfiniteData<MessagesPage, number | undefined> | undefined,
): ChatMessage[] {
  if (!data) return [];
  const seen = new Set<string>();
  const out: ChatMessage[] = [];
  for (const page of [...data.pages].reverse()) {
    for (const message of page.items) {
      const key = message.id;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(message);
    }
  }
  return out.sort((a, b) => Number(a.id) - Number(b.id));
}

/** Inserts a message into the newest page (realtime or REST send). */
export function appendMessage(
  data: InfiniteData<MessagesPage, number | undefined> | undefined,
  message: ChatMessage,
): InfiniteData<MessagesPage, number | undefined> {
  const base: InfiniteData<MessagesPage, number | undefined> = data ?? {
    pages: [{ items: [], hasMore: false }],
    pageParams: [undefined],
  };
  const exists = base.pages.some((page) =>
    page.items.some(
      (item) =>
        item.id === message.id ||
        (message.clientMsgId && item.clientMsgId === message.clientMsgId),
    ),
  );
  if (exists) {
    return {
      ...base,
      pages: base.pages.map((page) => ({
        ...page,
        items: page.items.map((item) =>
          item.id === message.id ||
          (message.clientMsgId && item.clientMsgId === message.clientMsgId)
            ? message
            : item,
        ),
      })),
    };
  }
  const [first, ...rest] = base.pages;
  return {
    ...base,
    pages: [{ ...first, items: [...(first?.items ?? []), message] }, ...rest],
  };
}

function moveThreadToTop(
  data: InfiniteData<Page<ChatThread>, string | undefined>,
  threadId: string,
  updater: (thread: ChatThread) => ChatThread,
): {
  data: InfiniteData<Page<ChatThread>, string | undefined>;
  found: boolean;
} {
  let target: ChatThread | undefined;
  for (const page of data.pages) {
    const match = page.items.find((item) => item.id === threadId);
    if (match) {
      target = match;
      break;
    }
  }
  if (!target) return { data, found: false };
  const updated = updater(target);
  const nextPages = data.pages.map((page, index) => {
    const without = page.items.filter((item) => item.id !== threadId);
    return {
      ...page,
      items: index === 0 ? [updated, ...without] : without,
    };
  });
  return { data: { ...data, pages: nextPages }, found: true };
}

/** Patches the cached inbox row on `message.new` and floats it to the top. */
export function patchThreadsOnMessage(
  data: InfiniteData<Page<ChatThread>, string | undefined> | undefined,
  message: ChatMessage,
  currentUserId?: string,
): {
  data: InfiniteData<Page<ChatThread>, string | undefined> | undefined;
  found: boolean;
} {
  if (!data) return { data, found: false };
  const preview = message.removed
    ? "[Message removed]"
    : message.encrypted
      ? "Encrypted message"
      : message.text.slice(0, 140);
  const fromOther =
    Boolean(message.senderMemberId) && message.senderMemberId !== currentUserId;
  return moveThreadToTop(data, message.threadId, (thread) => ({
    ...thread,
    lastMessageAt: message.createdAt,
    lastMessagePreview: preview,
    unread: fromOther ? thread.unread + 1 : thread.unread,
  }));
}

/** Patches the cached inbox row on `thread.updated` when preview metadata is supplied. */
export function patchThreadsOnThreadUpdate(
  data: InfiniteData<Page<ChatThread>, string | undefined> | undefined,
  payload: { threadId?: string; lastMessageAt?: string; preview?: string },
  incrementUnread: boolean,
): {
  data: InfiniteData<Page<ChatThread>, string | undefined> | undefined;
  found: boolean;
} {
  if (!data || !payload.threadId || !payload.lastMessageAt) {
    return { data, found: false };
  }
  return moveThreadToTop(data, payload.threadId, (thread) => ({
    ...thread,
    lastMessageAt: payload.lastMessageAt ?? thread.lastMessageAt,
    lastMessagePreview:
      payload.preview !== undefined
        ? payload.preview
        : thread.lastMessagePreview,
    unread: incrementUnread ? thread.unread + 1 : thread.unread,
  }));
}

/** Updates a single thread's unread count in the cached inbox list. */
export function patchThreadsOnUnread(
  data: InfiniteData<Page<ChatThread>, string | undefined> | undefined,
  threadId: string,
  unread: number,
): {
  data: InfiniteData<Page<ChatThread>, string | undefined> | undefined;
  found: boolean;
} {
  if (!data) return { data, found: false };
  let found = false;
  const pages = data.pages.map((page) => ({
    ...page,
    items: page.items.map((item) => {
      if (item.id !== threadId) return item;
      found = true;
      return item.unread === unread ? item : { ...item, unread };
    }),
  }));
  return { data: found ? { ...data, pages } : data, found };
}

export function useSendMessage(threadId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      input:
        | { clientMsgId: string; text: string }
        | {
            clientMsgId: string;
            ciphertext: string;
            epoch: number;
            deviceId: string;
          },
    ) =>
      api.post<ChatMessage>(`/chat/threads/${seg(threadId)}/messages`, input, {
        idempotencyKey: input.clientMsgId,
      }),
    onSuccess: (message) => {
      queryClient.setQueryData<InfiniteData<MessagesPage, number | undefined>>(
        keys.chat.messages(threadId),
        (data) => appendMessage(data, message),
      );
      let found = false;
      queryClient.setQueryData<
        InfiniteData<Page<ChatThread>, string | undefined>
      >(keys.chat.threads, (data) => {
        const res = patchThreadsOnMessage(
          data,
          message,
          message.senderMemberId ?? undefined,
        );
        found = res.found;
        return res.data;
      });
      if (!found) {
        queryClient.invalidateQueries({ queryKey: keys.chat.threads });
      }
    },
    meta: { suppressErrorToast: true },
  });
}

export function useMarkRead(threadId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (lastReadMessageId: number) =>
      api.post<{ threadId: string; unread: number }>(
        `/chat/threads/${seg(threadId)}/read`,
        { lastReadMessageId },
      ),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: keys.chat.threads });
      const prevThreads = queryClient.getQueryData<
        InfiniteData<Page<ChatThread>, string | undefined>
      >(keys.chat.threads);
      queryClient.setQueryData<
        InfiniteData<Page<ChatThread>, string | undefined>
      >(
        keys.chat.threads,
        (data) => patchThreadsOnUnread(data, threadId, 0).data,
      );
      return { prevThreads };
    },
    onError: (_error, _vars, context) => {
      if (context?.prevThreads !== undefined) {
        queryClient.setQueryData(keys.chat.threads, context.prevThreads);
      }
    },
    onSuccess: (res) => {
      queryClient.setQueryData<
        InfiniteData<Page<ChatThread>, string | undefined>
      >(
        keys.chat.threads,
        (data) => patchThreadsOnUnread(data, threadId, res.unread).data,
      );
      queryClient.invalidateQueries({ queryKey: keys.notifications.unread });
    },
    meta: { suppressErrorToast: true },
  });
}

export function useAgreedTerms(threadId: string | undefined) {
  return useQuery({
    queryKey: keys.chat.terms(threadId ?? ""),
    queryFn: () =>
      api.get<Items<AgreedTerms>>(
        `/chat/threads/${seg(threadId ?? "")}/agreed-terms`,
      ),
    enabled: Boolean(threadId),
  });
}

export function useProposeTerms(threadId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AgreedTermsInput) =>
      api.post<AgreedTerms>(
        `/chat/threads/${seg(threadId)}/agreed-terms`,
        input,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: keys.chat.terms(threadId) }),
    meta: { successToast: "Terms sent to the talent" },
  });
}

export interface UnlockQuote {
  cost: number;
  /** APPLICANT: the talent applied (or accepted an invitation). DIRECT: outreach. */
  kind: "APPLICANT" | "DIRECT";
  balance: number;
  threadId: string | null;
}

/** What opening this conversation costs now; an existing one is free. */
export function useUnlockQuote(
  listingId: string,
  talentId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: ["chat", "unlock-quote", listingId, talentId],
    queryFn: () =>
      api.get<UnlockQuote>("/chat/unlock-quote", {
        query: { listingId, talentId },
      }),
    enabled: enabled && Boolean(listingId && talentId),
  });
}

/**
 * Opens (or returns) the thread for a talent and listing. `expectedCost` is
 * the quoted price: a different current price is refused (UNLOCK_PRICE_CHANGED)
 * before anything is charged.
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
        "/chat/unlock",
        {
          listingId: input.listingId,
          talentId: input.talentId,
          ...(input.expectedCost !== undefined
            ? { expectedCost: input.expectedCost }
            : {}),
        },
        { idempotencyKey: input.idempotencyKey },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.chat.threads });
      queryClient.invalidateQueries({ queryKey: keys.credits.wallet });
      queryClient.invalidateQueries({ queryKey: keys.credits.ledger });
    },
    meta: { suppressErrorToast: true },
  });
}

/** Talent confirms the latest proposed agreed terms. */
export function useConfirmTerms(threadId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (termsId: string) =>
      api.post<unknown>(`/agreed-terms/${seg(termsId)}/confirm`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.chat.terms(threadId) });
    },
    meta: { successToast: "Terms confirmed" },
  });
}

/** Talent shares the published post URL inside the chat thread. */
export function useSharePostLink(threadId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (url: string) =>
      api.post<ChatMessage>(`/chat/threads/${seg(threadId)}/post-link`, {
        url,
      }),
    onSuccess: (message) => {
      queryClient.setQueryData<InfiniteData<MessagesPage, number | undefined>>(
        keys.chat.messages(threadId),
        (prev) => appendMessage(prev, message),
      );
      let found = false;
      queryClient.setQueryData<
        InfiniteData<Page<ChatThread>, string | undefined>
      >(keys.chat.threads, (data) => {
        const res = patchThreadsOnMessage(
          data,
          message,
          message.senderMemberId ?? undefined,
        );
        found = res.found;
        return res.data;
      });
      if (!found) {
        queryClient.invalidateQueries({ queryKey: keys.chat.threads });
      }
    },
    meta: { successToast: "Post link shared" },
  });
}
