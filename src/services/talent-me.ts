/** Talent side: own profile and onboarding, KYC, feeds, listing detail, apply, applications. */
import {
  type InfiniteData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { api, newId, seg } from "@/lib/api/client";
import { compactQuery, useCursorList } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import type {
  ApplicationEvent,
  ApplicationStatus,
  CompensationType,
  FeedSummary,
  Gender,
  Items,
  KycDocType,
  KycSubmission,
  Listing,
  ListingDetail,
  MyApplication,
  OwnTalentProfile,
  Page,
  RateCardEntry,
  RateSuggestions,
  SocialPlatform,
  TalentApplicationDetail,
  TalentLink,
  TalentLinkKind,
  TalentStats,
} from "@/lib/api/types";

// ─── Own profile ────────────────────────────────────────────────────────────

export function useTalentMe(enabled = true) {
  return useQuery({
    queryKey: keys.talentMe,
    queryFn: () => api.get<OwnTalentProfile>("/talent/me"),
    enabled,
    staleTime: 60_000,
  });
}

function useProfileWrite<I>(
  path: string,
  options?: {
    method?: "put" | "delete";
    successToast?: string;
    silent?: boolean;
  },
) {
  const queryClient = useQueryClient();
  const method = options?.method ?? "put";
  return useMutation({
    mutationFn: (input: I) =>
      method === "put"
        ? api.put<OwnTalentProfile>(path, input)
        : api.delete<OwnTalentProfile>(path),
    onSuccess: (profile) => {
      if (profile) queryClient.setQueryData(keys.talentMe, profile);
      void queryClient.invalidateQueries({ queryKey: keys.me });
    },
    ...(options?.successToast && !options?.silent
      ? { meta: { successToast: options.successToast } }
      : {}),
  });
}

export interface BasicInput {
  displayName: string;
  stageName?: string | null;
  gender: Gender;
  dob: string;
  cityId: number;
  languageCodes: string[];
  bio?: string | null;
  profilePhotoMediaId?: string | null;
  guardian?: { name: string; relationship: "PARENT" | "LEGAL_GUARDIAN" };
}

export const useSaveBasic = () =>
  useProfileWrite<BasicInput>("/talent/me/basic", {
    successToast: "Personal details saved",
  });
/** The old handle keeps redirecting (HANDLE_CHANGE_TOO_SOON within 30 days). */
export const useSaveTalentHandle = () =>
  useProfileWrite<{ handle: string }>("/talent/me/handle", {
    successToast: "Handle saved",
  });
export const useSaveCategories = () =>
  useProfileWrite<{ categoryCodes: string[] }>("/talent/me/categories", {
    successToast: "Roles & categories saved",
  });
export const useSaveInterests = () =>
  useProfileWrite<{ interestCodes: string[] }>("/talent/me/interests", {
    successToast: "Collaboration preferences saved",
  });
export const useSaveCreator = (options?: { silent?: boolean }) =>
  useProfileWrite<{
    nicheCodes: string[];
    rateCard: RateCardEntry[];
    audienceNotes?: string | null;
    sampleReelUrls: string[];
    /** Same order as the URLs; "" for an untitled reel. */
    sampleReelTitles?: string[];
  }>("/talent/me/creator", {
    successToast: "Creator profile saved",
    silent: options?.silent,
  });
export const useSaveCasting = () =>
  useProfileWrite<{
    heightCm: number;
    bodyType: string;
    screenAgeMin: number;
    screenAgeMax: number;
    sceneComfortCodes: string[];
    sceneComfortConfirmed: true;
    skills?: string[];
    dayRatePaise?: number | null;
    /** A YouTube, Vimeo or Instagram link instead of an uploaded showreel. */
    showreelUrl?: string | null;
    baseCityId?: number | null;
  }>("/talent/me/casting", {
    successToast: "Casting profile saved",
  });

export function useTalentStats(enabled = true) {
  return useQuery({
    queryKey: keys.talentStats,
    queryFn: () => api.get<TalentStats>("/talent/me/stats"),
    enabled,
  });
}

export const useSaveAvailability = () =>
  useProfileWrite<{ openToOpportunities: boolean }>("/talent/me/availability", {
    successToast: "Availability updated",
  });

/** Portfolio and past-brand links; the profile refetches after each change. */
export function useTalentLinks() {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: keys.talentMe });
  return {
    add: useMutation({
      mutationFn: (input: {
        kind: TalentLinkKind;
        url: string;
        label?: string;
      }) => api.post<TalentLink>("/talent/me/links", input),
      onSuccess: refresh,
      meta: { successToast: "Link added" },
    }),
    remove: useMutation({
      mutationFn: (id: string) =>
        api.delete<unknown>(`/talent/me/links/${seg(id)}`),
      onSuccess: refresh,
      meta: { successToast: "Link removed" },
    }),
  };
}

/** Starts connecting a social account: the browser goes to the platform. */
export function useConnectSocial() {
  return useMutation({
    mutationFn: (platform: SocialPlatform) =>
      api.post<{ url: string }>(`/talent/me/social/${platform}/connect`),
    onSuccess: ({ url }) => {
      window.location.assign(url);
    },
  });
}

export function useDisconnectSocial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (platform: SocialPlatform) =>
      api.delete<OwnTalentProfile>(`/talent/me/social/${platform}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.talentMe }),
    meta: { successToast: "Social account disconnected" },
  });
}
export const useSaveRates = () =>
  useProfileWrite<{
    minRatePaise?: number | null;
    dayRatePaise?: number | null;
    ratesNote?: string | null;
  }>("/talent/me/rates", {
    successToast: "Rates saved",
  });

export function useSaveSocial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      platform: SocialPlatform;
      handle: string;
      followers: number;
      avgViews?: number | null;
      engagementRate?: number | null;
      profileUrl?: string | null;
    }) => {
      const { platform, ...body } = input;
      return api.put<OwnTalentProfile>(`/talent/me/social/${platform}`, body);
    },
    onSuccess: (profile) => queryClient.setQueryData(keys.talentMe, profile),
    meta: { successToast: "Social profile saved" },
  });
}

export type MediaSlot =
  | "CASTING_PHOTO"
  | "SAMPLE_REEL"
  | "SHOWREEL"
  | "PORTFOLIO";

export function useAttachMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      slot: MediaSlot;
      position: number;
      mediaId: string | null;
    }) =>
      input.mediaId
        ? api.put<OwnTalentProfile>(
            `/talent/me/media/${input.slot}/${input.position}`,
            {
              mediaId: input.mediaId,
            },
          )
        : api.delete<OwnTalentProfile>(
            `/talent/me/media/${input.slot}/${input.position}`,
          ),
    onSuccess: (profile) => {
      if (profile) queryClient.setQueryData(keys.talentMe, profile);
      else void queryClient.invalidateQueries({ queryKey: keys.talentMe });
    },
    meta: {
      successToast: (_d, variables) =>
        (variables as { mediaId: string | null }).mediaId
          ? "Media saved"
          : "Media removed",
    },
  });
}

export function useRateSuggestions(enabled = true) {
  return useQuery({
    queryKey: keys.rateSuggestions,
    queryFn: () => api.get<RateSuggestions>("/talent/me/rate-suggestions"),
    enabled,
  });
}

// ─── KYC and guardian consent ───────────────────────────────────────────────

export function useMyKyc() {
  return useQuery({
    queryKey: keys.kyc,
    queryFn: () => api.get<Items<KycSubmission>>("/kyc/submissions/mine"),
  });
}

export function useSubmitKyc() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      subject: "SELF" | "GUARDIAN" | "CHILD";
      docType: KycDocType;
      /** Absent for a birth certificate or school ID. */
      idLast4?: string;
      docMediaIds: string[];
      selfieMediaId?: string;
    }) => api.post<KycSubmission>("/kyc/submissions", input),
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: keys.kyc });
      void queryClient.invalidateQueries({ queryKey: keys.talentMe });
      // Submitting completes the onboarding KYC step; route guards read /me.
      await queryClient.invalidateQueries({ queryKey: keys.me });
    },
    meta: { successToast: "Verification submitted for review" },
  });
}

export function useGuardianConsent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      guardianName: string;
      relationship: "PARENT" | "LEGAL_GUARDIAN";
      relationshipProofMediaId: string;
      consentTextVersion: number;
    }) => api.post<unknown>("/guardian-consent", input),
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: keys.talentMe });
      void queryClient.invalidateQueries({ queryKey: keys.kyc });
      await queryClient.invalidateQueries({ queryKey: keys.me });
    },
    meta: { successToast: "Guardian consent saved" },
  });
}

// ─── Feed and listing detail ────────────────────────────────────────────────

export interface FeedFilters {
  payType?: CompensationType;
  city?: number;
  lang?: string;
  category?: string;
  role?: string;
  age?: number;
  gender?: Gender;
  platform?: SocialPlatform;
  sort?: "match" | "recent";
  q?: string;
}

/** Feed pages carry the ranked total (at most 500). */
export type FeedPage = Page<Listing> & {
  total?: number;
  totalCapped?: boolean;
};

export function useFeed(
  type: "ALL" | "COLLAB" | "CASTING",
  filters: FeedFilters,
  options?: { enabled?: boolean },
) {
  const query = compactQuery({ ...filters, limit: 20 });
  const endpoint =
    type === "ALL"
      ? "/feed/all"
      : type === "COLLAB"
        ? "/feed/collabs"
        : "/feed/casting";
  return useCursorList<Listing, FeedPage>(
    keys.feed(type, query),
    (cursor) =>
      api.get<FeedPage>(endpoint, {
        query: { ...query, cursor },
      }),
    options,
  );
}

export function useFeedSummary(enabled = true) {
  return useQuery({
    queryKey: keys.feedSummary,
    queryFn: () => api.get<FeedSummary>("/feed/summary"),
    enabled,
  });
}

export function useSavedFeed(enabled = true) {
  return useCursorList<Listing, Page<Listing>>(
    keys.feedSaved,
    (cursor) =>
      api.get<Page<Listing>>("/feed/saved", {
        query: compactQuery({ cursor, limit: 20 }),
      }),
    { enabled },
  );
}

export function useToggleSaveListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ listingId, save }: { listingId: string; save: boolean }) =>
      save
        ? api.put<{ saved: boolean }>(`/feed/saved/${seg(listingId)}`, {})
        : api.delete<{ saved: boolean }>(`/feed/saved/${seg(listingId)}`),
    onMutate: async ({ listingId, save }) => {
      await queryClient.cancelQueries({ queryKey: ["feed"] });
      await queryClient.cancelQueries({
        queryKey: keys.listings.detail(listingId),
      });
      const prevDetail = queryClient.getQueryData<ListingDetail>(
        keys.listings.detail(listingId),
      );
      const prevFeeds = queryClient.getQueriesData<
        InfiniteData<Page<Listing>, string | undefined>
      >({ queryKey: ["feed"] });

      if (prevDetail) {
        queryClient.setQueryData<ListingDetail>(
          keys.listings.detail(listingId),
          { ...prevDetail, isSaved: save },
        );
      }
      queryClient.setQueriesData<
        InfiniteData<Page<Listing>, string | undefined>
      >({ queryKey: ["feed"] }, (data) => {
        if (!data?.pages) return data;
        return {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: Array.isArray(page.items)
              ? page.items.map((item) =>
                  item.id === listingId ? { ...item, isSaved: save } : item,
                )
              : page.items,
          })),
        };
      });
      return { prevDetail, prevFeeds };
    },
    onError: (_error, { listingId }, context) => {
      if (!context) return;
      if (context.prevDetail !== undefined) {
        queryClient.setQueryData(
          keys.listings.detail(listingId),
          context.prevDetail,
        );
      }
      for (const [key, data] of context.prevFeeds) {
        queryClient.setQueryData(key, data);
      }
    },
    onSettled: (_res, _err, { listingId }) => {
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
      void queryClient.invalidateQueries({
        queryKey: keys.listings.detail(listingId),
      });
    },
    meta: {
      successToast: (_d, variables) =>
        (variables as { save: boolean }).save
          ? "Saved to your list"
          : "Removed from saved",
    },
  });
}

export function useListingDetail(id: string | undefined) {
  return useQuery({
    queryKey: keys.listings.detail(id ?? ""),
    queryFn: () => api.get<ListingDetail>(`/listings/${seg(id ?? "")}`),
    enabled: Boolean(id),
  });
}

// ─── Apply and applications ─────────────────────────────────────────────────

export interface ApplyInput {
  listingId: string;
  roleId?: string;
  quotePaise?: number;
  pitch?: string;
  availableFrom?: string;
  availableTo?: string;
  auditionMediaId?: string;
  negotiation?: { requestedPaise: number; reason?: string };
  disclosures: { ad?: number; scene?: number; guardianNotice?: boolean };
}

/** One idempotency key per apply attempt so a retry after a timeout cannot double-apply. */
export function useApply() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ApplyInput & { idempotencyKey?: string }) => {
      const { idempotencyKey, ...body } = input;
      return api.post<TalentApplicationDetail>("/applications", body, {
        idempotencyKey: idempotencyKey ?? newId(),
      });
    },
    onSuccess: (application) => {
      void queryClient.invalidateQueries({ queryKey: keys.applications.all });
      void queryClient.invalidateQueries({
        queryKey: keys.listings.detail(application.listingId),
      });
    },
    meta: { successToast: "Application submitted" },
  });
}

export function useMyApplications(status?: ApplicationStatus) {
  const query = compactQuery({ status, limit: 30 });
  return useCursorList<MyApplication>(
    keys.applications.mine(status),
    (cursor) =>
      api.get<Page<MyApplication>>("/applications/mine", {
        query: { ...query, cursor },
      }),
  );
}

export function useTalentApplication(id: string | undefined) {
  return useQuery({
    queryKey: keys.applications.detail(id ?? ""),
    queryFn: () =>
      api.get<TalentApplicationDetail>(`/applications/${seg(id ?? "")}`),
    enabled: Boolean(id),
  });
}

export function useApplicationTimeline(id: string | undefined) {
  return useQuery({
    queryKey: keys.applications.timeline(id ?? ""),
    queryFn: () =>
      api.get<Items<ApplicationEvent>>(
        `/applications/${seg(id ?? "")}/timeline`,
      ),
    enabled: Boolean(id),
  });
}

export function useRequestNegotiation(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { requestedPaise: number; reason?: string }) =>
      api.post<unknown>(
        `/applications/${seg(applicationId)}/negotiations`,
        input,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.applications.all });
    },
    meta: { successToast: "Request sent to the company" },
  });
}

export function useWithdrawApplication(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.post<unknown>(`/applications/${seg(applicationId)}/withdraw`),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: keys.applications.all }),
    meta: { successToast: "Application withdrawn" },
  });
}
