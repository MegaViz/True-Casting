/**
 * Invitations to a live post (WC-20): a company invites a talent; messaging
 * is charged only after the talent accepts.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type Query, seg } from "@/lib/api/client";
import { compactQuery, useCursorList } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import type {
  CompanySummary,
  ListingStatus,
  ListingType,
  Page,
} from "@/lib/api/types";

export type InvitationStatus =
  | "PENDING"
  | "ACCEPTED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";

export interface Invitation {
  id: string;
  listingId: string;
  talentId: string;
  message: string | null;
  status: InvitationStatus;
  threadId: string | null;
  expiresAt: string;
  respondedAt: string | null;
  createdAt: string;
}

export interface SentInvitation extends Invitation {
  talentName: string;
}

export interface MyInvitation extends Invitation {
  listing: {
    id: string;
    title: string;
    type: ListingType;
    status: ListingStatus;
    applyBy: string | null;
    company: CompanySummary;
  } | null;
}

const invitationKeys = {
  all: ["invitations"] as const,
  mine: ["invitations", "mine"] as const,
  sent: (query: Query) => ["invitations", "sent", query] as const,
};

export function useMyInvitations(enabled = true) {
  return useCursorList<MyInvitation>(
    invitationKeys.mine,
    (cursor) =>
      api.get<Page<MyInvitation>>("/invitations/mine", {
        query: { cursor, limit: 20 },
      }),
    { enabled },
  );
}

export function useSentInvitations(listingId?: string) {
  const query = compactQuery({ listingId, limit: 20 }) as Query;
  return useCursorList<SentInvitation>(invitationKeys.sent(query), (cursor) =>
    api.get<Page<SentInvitation>>("/invitations/sent", {
      query: { ...query, cursor },
    }),
  );
}

export function useInviteTalent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      listingId: string;
      talentId: string;
      message?: string;
    }) => api.post<Invitation>("/invitations", input),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: invitationKeys.all }),
    meta: { suppressErrorToast: true, successToast: "Invitation sent" },
  });
}

export function useInvitationAction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: "accept" | "decline" | "cancel") =>
      api.post<Invitation>(`/invitations/${seg(id)}/${action}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: invitationKeys.all });
      queryClient.invalidateQueries({ queryKey: keys.chat.threads });
    },
    meta: {
      successToast: (_d, action) =>
        action === "accept"
          ? "Invitation accepted"
          : action === "decline"
            ? "Invitation declined"
            : "Invitation cancelled",
    },
  });
}
