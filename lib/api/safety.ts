/** Member-side reports and blocks. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, seg } from "@/lib/api/client";
import { keys } from "@/lib/api/keys";
import type {
  Items,
  Report,
  ReportReason,
  ReportTargetType,
} from "@/lib/api/types";

export function useCreateReport() {
  return useMutation({
    mutationFn: (input: {
      targetType: ReportTargetType;
      targetId: string;
      reason: ReportReason;
      details?: string;
      /** Encrypted chat: messages this device decrypted, so staff can review them. */
      evidence?: { messageId: string; text: string }[];
    }) => api.post<Report>("/reports", input),
    meta: { successToast: "Report sent. Our safety team will review it." },
  });
}

export function useBlocks() {
  return useQuery({
    queryKey: keys.blocks,
    queryFn: () =>
      api.get<Items<{ memberId: string; blockedAt: string }>>("/blocks"),
  });
}

export function useUnblockMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) =>
      api.delete<void>(`/blocks/${seg(memberId)}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.blocks }),
    meta: { successToast: "Unblocked" },
  });
}

export function useBlockMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) =>
      api.post<{ memberId: string; blocked: true }>("/blocks", { memberId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.blocks });
      queryClient.invalidateQueries({ queryKey: keys.chat.threads });
    },
    meta: { successToast: "Member blocked" },
  });
}
