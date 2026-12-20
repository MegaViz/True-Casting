/**
 * Support chat with the True Casting team (`/support/threads`, staff side
 * `/admin/support/threads`). Text only; suspended accounts may use it, and
 * an APPEAL thread is how a suspension is appealed.
 */
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, type Query, seg } from "@/lib/api/client";
import { compactQuery, useCursorList } from "@/lib/api/hooks";
import type { AccountType, MemberStatus, Page } from "@/lib/api/types";

export type SupportCategory =
  | "ACCOUNT"
  | "PAYMENT"
  | "VERIFICATION"
  | "TECHNICAL"
  | "APPEAL"
  | "OTHER";
export type SupportStatus = "OPEN" | "WAITING_USER" | "RESOLVED";

export interface SupportThread {
  isTeam?: boolean;
  id: string;
  category: SupportCategory;
  subject: string;
  status: SupportStatus;
  unread: number;
  lastMessageAt: string;
  resolvedAt: string | null;
  createdAt: string;
}

export interface StaffSupportThread extends SupportThread {
  priority: boolean;
  assignedTo: string | null;
  member: {
    id: string;
    name: string;
    accountType: AccountType | null;
    status: MemberStatus;
  };
}

export interface SupportMessage {
  id: string;
  threadId: string;
  fromStaff: boolean;
  text: string;
  clientMsgId: string | null;
  createdAt: string;
}

export interface SupportMessagesPage {
  items: SupportMessage[];
  hasMore: boolean;
}

export interface StaffSupportView {
  thread: StaffSupportThread;
  member: {
    id: string;
    name: string;
    accountType: AccountType | null;
    status: MemberStatus;
    statusReason: string | null;
    suspendedUntil: string | null;
    email: string | null;
    phone: string | null;
    createdAt: string;
  };
  messages: SupportMessagesPage;
}

export const SUPPORT_CATEGORIES: { value: SupportCategory; label: string }[] = [
  { value: "ACCOUNT", label: "Account" },
  { value: "PAYMENT", label: "Payments and credits" },
  { value: "VERIFICATION", label: "Verification" },
  { value: "TECHNICAL", label: "Something is not working" },
  { value: "OTHER", label: "Something else" },
];

export const supportKeys = {
  all: ["support"] as const,
  threads: ["support", "threads"] as const,
  thread: (id: string) => ["support", "thread", id] as const,
  messages: (id: string) => ["support", "messages", id] as const,
  staff: ["admin", "support"] as const,
  inbox: (filters: Query) => ["admin", "support", "inbox", filters] as const,
  staffThread: (id: string) => ["admin", "support", "thread", id] as const,
};

/** Older pages are fetched with `before`; each page is oldest first. */
function useMessagePages(
  key: readonly unknown[],
  fetchPage: (before: number | undefined) => Promise<SupportMessagesPage>,
  enabled: boolean,
) {
  const query = useInfiniteQuery<
    SupportMessagesPage,
    Error,
    InfiniteData<SupportMessagesPage, number | undefined>,
    readonly unknown[],
    number | undefined
  >({
    queryKey: key,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: undefined,
    getNextPageParam: (last) =>
      last.hasMore && last.items[0] ? Number(last.items[0].id) : undefined,
    enabled,
  });
  // Pages arrive newest first; show the oldest page on top.
  const messages =
    query.data?.pages
      .slice()
      .reverse()
      .flatMap((page) => page.items) ?? [];
  return { ...query, messages };
}

// ─── Members (talent and companies) ──────────────────────────────────────────

export function useSupportThreads(enabled = true) {
  return useCursorList<SupportThread>(
    supportKeys.threads,
    (cursor) =>
      api.get<Page<SupportThread>>("/support/threads", {
        query: { cursor, limit: 25 },
      }),
    { enabled },
  );
}

export function useSupportThread(id: string) {
  return useQuery({
    queryKey: supportKeys.thread(id),
    queryFn: () => api.get<SupportThread>(`/support/threads/${seg(id)}`),
  });
}

export function useSupportMessages(id: string) {
  return useMessagePages(
    supportKeys.messages(id),
    (before) =>
      api.get<SupportMessagesPage>(`/support/threads/${seg(id)}/messages`, {
        query: compactQuery({ before, limit: 50 }) as Query,
      }),
    Boolean(id),
  );
}

export function useOpenSupportThread() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      category: SupportCategory;
      subject: string;
      text: string;
      clientMsgId: string;
    }) => api.post<SupportThread>("/support/threads", input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: supportKeys.threads }),
    meta: { successToast: "Support request sent" },
  });
}

export function useTeamSummary() {
  return useQuery({
    queryKey: [...supportKeys.threads, "team"],
    queryFn: () =>
      api.get<{ thread: (SupportThread & { preview: string }) | null }>(
        "/support/threads/team/summary",
      ),
  });
}

export function useTeamMessages(id: string, staff: boolean) {
  return useMessagePages(
    staff ? [...supportKeys.staff, "team", id] : supportKeys.messages(id),
    (before) =>
      api.get<SupportMessagesPage>(
        staff
          ? `/admin/support/threads/team/${seg(id)}/messages`
          : `/support/threads/${seg(id)}/messages`,
        {
          query: compactQuery({ before, limit: 50 }) as Query,
        },
      ),
    Boolean(id),
  );
}

export function useSendSupportMessage(id: string, staff = false, team = false) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { text: string; clientMsgId: string }) =>
      api.post<SupportMessage>(
        staff && team
          ? `/admin/support/threads/team/${seg(id)}/messages`
          : staff
            ? `/admin/support/threads/${seg(id)}/messages`
            : `/support/threads/${seg(id)}/messages`,
        input,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: staff
          ? supportKeys.staffThread(id)
          : supportKeys.messages(id),
      });
      queryClient.invalidateQueries({
        queryKey: staff ? supportKeys.staff : supportKeys.threads,
      });
    },
    meta: { suppressErrorToast: true },
  });
}

export function useMarkSupportRead(id: string, staff = false) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.post<unknown>(
        staff
          ? `/admin/support/threads/${seg(id)}/read`
          : `/support/threads/${seg(id)}/read`,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: staff ? supportKeys.staff : supportKeys.threads,
      }),
    meta: { suppressErrorToast: true },
  });
}

// ─── Staff ───────────────────────────────────────────────────────────────────

export interface SupportInboxFilters {
  status?: SupportStatus;
  category?: SupportCategory;
  priority?: "true" | "false";
  assigned?: "me" | "none";
  q?: string;
  limit?: number;
}

export function useSupportInbox(filters: SupportInboxFilters, enabled = true) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<
    StaffSupportThread,
    Page<StaffSupportThread> & { unreadThreads: number }
  >(
    supportKeys.inbox(query),
    (cursor) =>
      api.get<Page<StaffSupportThread> & { unreadThreads: number }>(
        "/admin/support/threads",
        { query: { ...query, cursor } },
      ),
    { enabled },
  );
}

/** The conversation and member summary; older messages load with `before`. */
export function useStaffSupportThread(id: string) {
  const views = useInfiniteQuery<
    StaffSupportView,
    Error,
    InfiniteData<StaffSupportView, number | undefined>,
    readonly unknown[],
    number | undefined
  >({
    queryKey: supportKeys.staffThread(id),
    queryFn: ({ pageParam }) =>
      api.get<StaffSupportView>(`/admin/support/threads/${seg(id)}`, {
        query: compactQuery({ before: pageParam, limit: 50 }) as Query,
      }),
    initialPageParam: undefined,
    getNextPageParam: (last) =>
      last.messages.hasMore && last.messages.items[0]
        ? Number(last.messages.items[0].id)
        : undefined,
  });
  const pages = views.data?.pages ?? [];
  return {
    ...views,
    view: pages[0] ?? null,
    messages: pages
      .slice()
      .reverse()
      .flatMap((page) => page.messages.items),
  };
}

export function useSupportAction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: "assign" | "resolve" | "reopen") =>
      api.post<StaffSupportThread>(
        `/admin/support/threads/${seg(id)}/${action}`,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: supportKeys.staff }),
    meta: { successToast: "Conversation updated" },
  });
}
