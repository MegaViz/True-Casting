/** Company listings: create, step saves, roles, preview, lifecycle, feature. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Query, seg } from "@/lib/api/client";
import { useCursorList } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import type {
  BillingDetailsInput,
  Listing,
  ListingPatch,
  ListingPreview,
  ListingRoleInput,
  ListingStatus,
  ListingSummary,
  ListingType,
  OrderCreated,
  Page,
} from "@/lib/api/types";

export function useMyListings(status?: ListingStatus) {
  const query: Query = { status, limit: 20 };
  return useCursorList<ListingSummary>(keys.listings.mine(query), (cursor) =>
    api.get<Page<ListingSummary>>("/listings/mine", {
      query: { ...query, cursor },
    }),
  );
}

export function useListing(id: string | undefined) {
  return useQuery({
    queryKey: keys.listings.detail(id ?? ""),
    queryFn: () => api.get<Listing>(`/listings/${seg(id ?? "")}`),
    enabled: Boolean(id),
  });
}

export function useListingPreview(id: string | undefined) {
  return useQuery({
    queryKey: keys.listings.preview(id ?? ""),
    queryFn: () =>
      api.get<ListingPreview>(`/listings/${seg(id ?? "")}/preview`),
    enabled: Boolean(id),
  });
}

function useListingCache() {
  const queryClient = useQueryClient();
  return (listing: Listing) => {
    queryClient.setQueryData(keys.listings.detail(listing.id), listing);
    queryClient.invalidateQueries({ queryKey: ["listings", "mine"] });
    queryClient.invalidateQueries({
      queryKey: keys.listings.preview(listing.id),
    });
  };
}

export function useCreateListing() {
  const update = useListingCache();
  return useMutation({
    mutationFn: (type: ListingType) => api.post<Listing>("/listings", { type }),
    onSuccess: update,
    meta: { successToast: "Draft created" },
  });
}

export function useDeleteListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<unknown>(`/listings/${seg(id)}`),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: keys.listings.detail(id) });
      queryClient.removeQueries({ queryKey: keys.listings.preview(id) });
      queryClient.invalidateQueries({ queryKey: ["listings", "mine"] });
    },
    meta: { successToast: "Draft deleted" },
  });
}

/** Step save; the caller passes the current `version` (409 VERSION_CONFLICT). */
export function usePatchListing(id: string, options?: { silent?: boolean }) {
  const update = useListingCache();
  return useMutation({
    mutationFn: (patch: ListingPatch) =>
      api.patch<Listing>(`/listings/${seg(id)}`, patch),
    onSuccess: update,
    meta: {
      suppressErrorToast: true,
      ...(options?.silent ? {} : { successToast: "Changes saved" }),
    },
  });
}

/** Step save where the listing id is supplied at call time (e.g. right after draft creation). */
export function usePatchListingById(options?: { silent?: boolean }) {
  const update = useListingCache();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ListingPatch }) =>
      api.patch<Listing>(`/listings/${seg(id)}`, patch),
    onSuccess: update,
    meta: {
      suppressErrorToast: true,
      ...(options?.silent ? {} : { successToast: "Changes saved" }),
    },
  });
}

export function useSubmitListingById() {
  const update = useListingCache();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<Listing>(`/listings/${seg(id)}/submit`),
    onSuccess: update,
    meta: { successToast: "Submitted for review" },
  });
}

export function usePutRoles(id: string, options?: { silent?: boolean }) {
  const update = useListingCache();
  return useMutation({
    mutationFn: (input: { version: number; roles: ListingRoleInput[] }) =>
      api.put<Listing>(`/listings/${seg(id)}/roles`, input),
    onSuccess: update,
    meta: {
      suppressErrorToast: true,
      ...(options?.silent ? {} : { successToast: "Roles saved" }),
    },
  });
}

function lifecycle(
  action: "submit" | "revise" | "close" | "complete",
  message: string,
) {
  return function useLifecycle(id: string) {
    const update = useListingCache();
    return useMutation({
      mutationFn: () => api.post<Listing>(`/listings/${seg(id)}/${action}`),
      onSuccess: update,
      meta: { successToast: message },
    });
  };
}

export const useSubmitListing = lifecycle("submit", "Submitted for review");
/** Takes a live post offline for editing; it returns after admin approval. */
export const useReviseListing = lifecycle(
  "revise",
  "The post is offline while you edit",
);
export const useCloseListing = lifecycle("close", "Listing closed");
export const useCompleteListing = lifecycle(
  "complete",
  "Listing marked completed",
);

/** Fixed promotion products (FEATURED_7D, TOP_SEARCH_3D, …) for a live post. */
export function usePromoteListing(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      productCode: string;
      billing?: BillingDetailsInput;
    }) =>
      api.post<
        | { viaPlan: true; featuredUntil: string }
        | ({ viaPlan: false } & OrderCreated)
      >(`/listings/${seg(id)}/promote`, input, { idempotencyKey: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.listings.detail(id) });
      queryClient.invalidateQueries({ queryKey: keys.billing.orders });
    },
    meta: {
      successToast: (data) =>
        (data as { viaPlan?: boolean } | undefined)?.viaPlan
          ? "Listing promoted"
          : "",
    },
  });
}
