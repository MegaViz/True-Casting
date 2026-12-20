/** Notification feed, unread count and mark-read. */
import {
  type InfiniteData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { useCursorList } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import type { AppNotification, Page } from "@/lib/api/types";

export function useNotifications(enabled = true) {
  return useCursorList<AppNotification>(
    keys.notifications.list,
    (cursor) =>
      api.get<Page<AppNotification>>("/notifications", {
        query: { cursor, limit: 20 },
      }),
    { enabled },
  );
}

export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: keys.notifications.unread,
    queryFn: () =>
      api.get<{ notifications: number }>("/notifications/unread-count"),
    enabled,
    staleTime: 60_000,
  });
}

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { ids: string[] } | { all: true }) =>
      api.post<{ updated: number }>("/notifications/read", input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: keys.notifications.all });
      const prevList = queryClient.getQueryData<
        InfiniteData<Page<AppNotification>, string | undefined>
      >(keys.notifications.list);
      const prevUnread = queryClient.getQueryData<{ notifications: number }>(
        keys.notifications.unread,
      );
      const idSet = "ids" in input ? new Set(input.ids) : null;
      let markedCount = 0;
      if (prevList) {
        queryClient.setQueryData<
          InfiniteData<Page<AppNotification>, string | undefined>
        >(keys.notifications.list, {
          ...prevList,
          pages: prevList.pages.map((page) => ({
            ...page,
            items: page.items.map((item) => {
              if (!item.read && (idSet === null || idSet.has(item.id))) {
                markedCount += 1;
                return { ...item, read: true };
              }
              return item;
            }),
          })),
        });
      }
      if (prevUnread) {
        queryClient.setQueryData(keys.notifications.unread, {
          notifications:
            idSet === null
              ? 0
              : Math.max(
                  0,
                  prevUnread.notifications - (markedCount || idSet.size),
                ),
        });
      }
      return { prevList, prevUnread };
    },
    onError: (_error, _input, context) => {
      if (!context) return;
      if (context.prevList !== undefined) {
        queryClient.setQueryData(keys.notifications.list, context.prevList);
      }
      if (context.prevUnread !== undefined) {
        queryClient.setQueryData(keys.notifications.unread, context.prevUnread);
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: keys.notifications.all }),
    meta: { suppressErrorToast: true },
  });
}

export type PortalArea = "company" | "member" | "admin";

/** truecasting://admin/<section>/<id> → admin panel route. */
function adminPath(section: string, kind?: string, id?: string) {
  if (section !== "admin" || !kind) return null;
  if (kind === "verifications")
    return id && !/^[0-9a-f-]{36}$/i.test(id)
      ? `/admin/verifications?type=${encodeURIComponent(id)}`
      : "/admin/verifications";
  const sections = ["listings", "reports", "users", "payments", "support"];
  if (!sections.includes(kind)) return null;
  // Payments has no detail page.
  return id && kind !== "payments"
    ? `/admin/${kind}/${encodeURIComponent(id)}`
    : `/admin/${kind}`;
}

/**
 * Maps the API's app deep links (truecasting://…) to portal routes (company
 * portal, member area, or admin panel). Unknown links fall back to the portal home.
 */
export function webPathForDeepLink(
  deepLink: string | null,
  area: PortalArea = "company",
): string {
  const home = area === "member" ? "/home" : `/${area}`;
  if (!deepLink) return home;
  const match = /^truecasting:\/\/(.+)$/.exec(deepLink);
  if (!match) return home;
  const [section, id, extra] = match[1].split("/");
  if (area === "admin") return adminPath(section, id, extra) ?? home;
  if (area === "member") {
    switch (section) {
      case "applications":
        return id ? `/home/applications/${id}` : "/home/applications";
      case "listings":
        return id ? `/home/listing/${id}` : "/home";
      case "chat":
        return id ? `/home/chat/${id}` : "/home/chat";
      case "profile":
      case "kyc":
        return "/home/profile";
      case "invitations":
        return "/home/applications";
      case "support":
        return id ? `/home/support/${id}` : "/home/support";
      default:
        return home;
    }
  }
  switch (section) {
    case "applications":
      return id ? `/company/applications/${id}` : "/company/listings";
    case "listings":
      return id ? `/company/listings/${id}` : "/company/listings";
    case "chat":
      return id ? `/company/chat/${id}` : "/company/chat";
    case "credits":
      return "/company/wallet";
    case "billing":
      return id === "invoices" && extra
        ? "/company/wallet/orders"
        : "/company/wallet";
    case "company":
      return id === "team"
        ? "/company/settings/team"
        : "/company/onboarding/verification";
    case "support":
      return id ? `/company/support/${id}` : "/company/support";
    case "profile":
      return "/company/settings/company";
    default:
      return home;
  }
}
