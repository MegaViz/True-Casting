/** Talent search, talent profiles (company view) and shortlists. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Query, seg } from "@/lib/api/client";
import { compactQuery, useCursorList } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import type {
  ApplicationStatus,
  Items,
  ListingStatus,
  ShortlistDetail,
  ShortlistSummary,
  TalentProfile,
  TalentSearchFilters,
  TalentSearchPage,
  TalentSearchResult,
} from "@/lib/api/types";

export function useTalentSearch(filters: TalentSearchFilters) {
  const query = compactQuery({ ...filters, limit: 20 }) as Query;
  return useCursorList<TalentSearchResult, TalentSearchPage>(
    keys.talent.search(query),
    (cursor) =>
      api.get<TalentSearchPage>("/talent-search", {
        query: { ...query, cursor },
      }),
  );
}

export interface CompanySearchResults {
  talent: { id: string; name: string }[];
  listings: { id: string; title: string; status: ListingStatus }[];
  applications: {
    id: string;
    talentName: string;
    listingTitle: string;
    status: ApplicationStatus;
  }[];
}

/** Header search: at most 5 of each, the company's own data only. */
export function useCompanySearch(q: string) {
  return useQuery({
    queryKey: ["company", "search", q],
    queryFn: () =>
      api.get<CompanySearchResults>("/company/search", { query: { q } }),
    enabled: q.length >= 2 && q.length <= 80,
    staleTime: 30_000,
  });
}

export function useTalentProfile(id: string | undefined) {
  return useQuery({
    queryKey: keys.talent.profile(id ?? ""),
    queryFn: () => api.get<TalentProfile>(`/talent/${seg(id ?? "")}`),
    enabled: Boolean(id),
  });
}

export function useShortlists() {
  return useQuery({
    queryKey: keys.shortlists.all,
    queryFn: () => api.get<Items<ShortlistSummary>>("/shortlists"),
  });
}

export function useShortlist(id: string | undefined) {
  return useQuery({
    queryKey: keys.shortlists.detail(id ?? ""),
    queryFn: () => api.get<ShortlistDetail>(`/shortlists/${seg(id ?? "")}`),
    enabled: Boolean(id),
  });
}

function useShortlistInvalidate() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: keys.shortlists.all });
}

export function useCreateShortlist() {
  const invalidate = useShortlistInvalidate();
  return useMutation({
    mutationFn: (name: string) =>
      api.post<ShortlistSummary>("/shortlists", { name }),
    onSuccess: invalidate,
    meta: { successToast: "Shortlist created" },
  });
}

export function useRenameShortlist() {
  const invalidate = useShortlistInvalidate();
  return useMutation({
    mutationFn: (input: { id: string; name: string }) =>
      api.patch<unknown>(`/shortlists/${seg(input.id)}`, { name: input.name }),
    onSuccess: invalidate,
    meta: { successToast: "Shortlist renamed" },
  });
}

export function useDeleteShortlist() {
  const invalidate = useShortlistInvalidate();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/shortlists/${seg(id)}`),
    onSuccess: invalidate,
    meta: { successToast: "Shortlist deleted" },
  });
}

export function useShortlistItem() {
  const queryClient = useQueryClient();
  const invalidate = useShortlistInvalidate();
  return useMutation({
    mutationFn: (input: {
      shortlistId: string;
      talentId: string;
      remove?: boolean;
      note?: string;
    }) => {
      const path = `/shortlists/${seg(input.shortlistId)}/items/${seg(input.talentId)}`;
      return input.remove
        ? api.delete<void>(path)
        : api.put<unknown>(path, input.note ? { note: input.note } : {});
    },
    onMutate: async ({ shortlistId, talentId, remove }) => {
      await queryClient.cancelQueries({ queryKey: keys.shortlists.all });
      const prevAll = queryClient.getQueryData<Items<ShortlistSummary>>(
        keys.shortlists.all,
      );
      const prevDetail = queryClient.getQueryData<ShortlistDetail>(
        keys.shortlists.detail(shortlistId),
      );
      if (prevAll) {
        queryClient.setQueryData<Items<ShortlistSummary>>(keys.shortlists.all, {
          items: prevAll.items.map((list) =>
            list.id === shortlistId
              ? {
                  ...list,
                  itemsCount: remove
                    ? Math.max(0, list.itemsCount - 1)
                    : list.itemsCount + 1,
                }
              : list,
          ),
        });
      }
      if (prevDetail && remove) {
        queryClient.setQueryData<ShortlistDetail>(
          keys.shortlists.detail(shortlistId),
          {
            ...prevDetail,
            items: prevDetail.items.filter(
              (item) => item.talentId !== talentId,
            ),
          },
        );
      }
      return { prevAll, prevDetail };
    },
    onError: (_error, { shortlistId }, context) => {
      if (!context) return;
      if (context.prevAll !== undefined) {
        queryClient.setQueryData(keys.shortlists.all, context.prevAll);
      }
      if (context.prevDetail !== undefined) {
        queryClient.setQueryData(
          keys.shortlists.detail(shortlistId),
          context.prevDetail,
        );
      }
    },
    onSettled: () => void invalidate(),
    meta: {
      successToast: (_data, variables) =>
        (variables as { remove?: boolean }).remove
          ? "Removed from shortlist"
          : "Saved to shortlist",
    },
  });
}
