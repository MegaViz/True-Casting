/** Talent side: own profile and onboarding, KYC, feeds, listing detail, apply, applications. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, newId, seg } from '@/api/client';
import { compactQuery, useCursorList } from '@/api/hooks';
import { keys } from '@/api/keys';
import type {
  ApplicationStatus,
  Banner,
  BannerPlacement,
  CompensationType,
  Gender,
  Items,
  KycDocType,
  KycSubmission,
  ListingDetail,
  Listing,
  MyApplication,
  OwnTalentProfile,
  Page,
  RateCardEntry,
  RateSuggestions,
  SocialPlatform,
  TalentApplicationDetail,
  TalentLink,
  TalentLinkKind,
} from '@/api/types';

// ─── Own profile ────────────────────────────────────────────────────────────

export function useTalentMe(enabled = true) {
  return useQuery({
    queryKey: keys.talentMe,
    queryFn: () => api.get<OwnTalentProfile>('/talent/me'),
    enabled,
  });
}

function useProfileWrite<I>(path: string, method: 'put' | 'delete' = 'put') {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: I) =>
      method === 'put'
        ? api.put<OwnTalentProfile>(path, input)
        : api.delete<OwnTalentProfile>(path),
    onSuccess: (profile) => {
      if (profile) queryClient.setQueryData(keys.talentMe, profile);
      void queryClient.invalidateQueries({ queryKey: keys.me });
    },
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
  guardian?: { name: string; relationship: 'PARENT' | 'LEGAL_GUARDIAN' };
}

export const useSaveBasic = () => useProfileWrite<BasicInput>('/talent/me/basic');
/** The old handle keeps redirecting (HANDLE_CHANGE_TOO_SOON within 30 days). */
export const useSaveTalentHandle = () => useProfileWrite<{ handle: string }>('/talent/me/handle');
export const useSaveCategories = () =>
  useProfileWrite<{ categoryCodes: string[] }>('/talent/me/categories');
export const useSaveInterests = () =>
  useProfileWrite<{ interestCodes: string[] }>('/talent/me/interests');
export const useSaveCreator = () =>
  useProfileWrite<{
    nicheCodes: string[];
    rateCard: RateCardEntry[];
    audienceNotes?: string | null;
    sampleReelUrls: string[];
    /** Same order as the URLs; '' for an untitled reel. */
    sampleReelTitles?: string[];
  }>('/talent/me/creator');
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
    /** A YouTube, Instagram or Facebook link instead of an uploaded showreel. */
    showreelUrl?: string | null;
  }>('/talent/me/casting');

export const useSaveAvailability = () =>
  useProfileWrite<{ openToOpportunities: boolean }>('/talent/me/availability');

/** Portfolio and past-brand links; the profile refetches after each change. */
export function useTalentLinks() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: keys.talentMe });
  return {
    add: useMutation({
      mutationFn: (input: { kind: TalentLinkKind; url: string; label?: string }) =>
        api.post<TalentLink>('/talent/me/links', input),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.delete<unknown>(`/talent/me/links/${seg(id)}`),
      onSuccess: refresh,
    }),
  };
}

/** Returns the platform's sign-in URL; the app opens it in the browser. */
export function useConnectSocial() {
  return useMutation({
    mutationFn: (platform: SocialPlatform) =>
      api.post<{ url: string }>(`/talent/me/social/${platform}/connect`),
  });
}
export const useSaveRates = () =>
  useProfileWrite<{
    minRatePaise?: number | null;
    dayRatePaise?: number | null;
    ratesNote?: string | null;
  }>('/talent/me/rates');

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
  });
}

export function useRemoveSocial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (platform: SocialPlatform) =>
      api.delete<OwnTalentProfile>(`/talent/me/social/${platform}`),
    onSuccess: (profile) => queryClient.setQueryData(keys.talentMe, profile),
  });
}

export type MediaSlot = 'CASTING_PHOTO' | 'SAMPLE_REEL' | 'SHOWREEL' | 'PORTFOLIO';

export function useAttachMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { slot: MediaSlot; position: number; mediaId: string | null }) =>
      input.mediaId
        ? api.put<OwnTalentProfile>(`/talent/me/media/${input.slot}/${input.position}`, {
            mediaId: input.mediaId,
          })
        : api.delete<OwnTalentProfile>(`/talent/me/media/${input.slot}/${input.position}`),
    onSuccess: (profile) => {
      if (profile) queryClient.setQueryData(keys.talentMe, profile);
      else void queryClient.invalidateQueries({ queryKey: keys.talentMe });
    },
  });
}

export function useRateSuggestions(enabled = true) {
  return useQuery({
    queryKey: keys.rateSuggestions,
    queryFn: () => api.get<RateSuggestions>('/talent/me/rate-suggestions'),
    enabled,
  });
}

// ─── KYC and guardian consent ───────────────────────────────────────────────

export function useMyKyc() {
  return useQuery({
    queryKey: keys.kyc,
    queryFn: () => api.get<Items<KycSubmission>>('/kyc/submissions/mine'),
  });
}

export function useSubmitKyc() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      subject: 'SELF' | 'GUARDIAN' | 'CHILD';
      docType: KycDocType;
      /** Absent for a birth certificate or school ID. */
      idLast4?: string;
      docMediaIds: string[];
      selfieMediaId?: string;
    }) => api.post<KycSubmission>('/kyc/submissions', input),
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: keys.kyc });
      void queryClient.invalidateQueries({ queryKey: keys.talentMe });
      // Submitting completes the onboarding KYC step; the route guard reads /me.
      await queryClient.invalidateQueries({ queryKey: keys.me });
    },
  });
}

export function useGuardianConsent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      guardianName: string;
      relationship: 'PARENT' | 'LEGAL_GUARDIAN';
      relationshipProofMediaId: string;
      consentTextVersion: number;
    }) => api.post<unknown>('/guardian-consent', input),
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: keys.talentMe });
      void queryClient.invalidateQueries({ queryKey: keys.kyc });
      await queryClient.invalidateQueries({ queryKey: keys.me });
    },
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
  q?: string;
}

/** Feed pages carry the ranked total (at most 500). */
export type FeedPage = Page<Listing> & { total?: number; totalCapped?: boolean };

export function useFeed(type: 'COLLAB' | 'CASTING', filters: FeedFilters) {
  const query = compactQuery({ ...filters, limit: 20 });
  return useCursorList<Listing, FeedPage>(keys.feed(type, query), (cursor) =>
    api.get<FeedPage>(type === 'COLLAB' ? '/feed/collabs' : '/feed/casting', {
      query: { ...query, cursor },
    })
  );
}

export function useBanners(placement: BannerPlacement) {
  return useQuery({
    queryKey: keys.banners(placement),
    queryFn: () => api.get<Items<Banner>>('/banners', { query: { placement } }),
    staleTime: 5 * 60_000,
  });
}

export function useListingDetail(id: string | undefined) {
  return useQuery({
    queryKey: keys.listings.detail(id ?? ''),
    queryFn: () => api.get<ListingDetail>(`/listings/${seg(id ?? '')}`),
    enabled: Boolean(id),
  });
}

// ─── Apply and applications ─────────────────────────────────────────────────

export interface ApplyInput {
  listingId: string;
  roleId?: string;
  quotePaise?: number;
  pitch?: string;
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
      return api.post<TalentApplicationDetail>('/applications', body, {
        idempotencyKey: idempotencyKey ?? newId(),
      });
    },
    onSuccess: (application) => {
      void queryClient.invalidateQueries({ queryKey: keys.applications.all });
      void queryClient.invalidateQueries({
        queryKey: keys.listings.detail(application.listingId),
      });
    },
  });
}

export function useMyApplications(status?: ApplicationStatus, enabled = true) {
  const query = compactQuery({ status, limit: 30 });
  return useCursorList<MyApplication>(
    keys.applications.mine(status),
    (cursor) => api.get<Page<MyApplication>>('/applications/mine', { query: { ...query, cursor } }),
    { enabled }
  );
}

export function useTalentApplication(id: string | undefined) {
  return useQuery({
    queryKey: keys.applications.detail(id ?? ''),
    queryFn: () => api.get<TalentApplicationDetail>(`/applications/${seg(id ?? '')}`),
    enabled: Boolean(id),
  });
}

export function useRequestNegotiation(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { requestedPaise: number; reason?: string }) =>
      api.post<unknown>(`/applications/${seg(applicationId)}/negotiations`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.applications.all });
    },
    meta: { successToast: 'Request sent to the company' },
  });
}

export function useWithdrawApplication(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<unknown>(`/applications/${seg(applicationId)}/withdraw`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.applications.all }),
    meta: { successToast: 'Application withdrawn' },
  });
}
