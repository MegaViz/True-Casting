/** Company side: profile, verification, listings, applicants, talent search, shortlists, wallet. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api, seg } from '@/api/client';
import { compactQuery, useCursorList } from '@/api/hooks';
import { keys } from '@/api/keys';
import type {
  Applicant,
  ApplicantsPage,
  ApplicationDetail,
  ApplicationEvent,
  ApplicationStatus,
  CompanyProfile,
  CompanyProfileInput,
  CompanyVerificationState,
  Items,
  LedgerEntry,
  Listing,
  ListingPatch,
  ListingPreview,
  ListingRoleInput,
  ListingStatus,
  ListingSummary,
  ListingType,
  MediaView,
  Page,
  PricingCatalog,
  ShortlistDetail,
  ShortlistSummary,
  TalentProfile,
  TalentSearchFilters,
  TalentSearchPage,
  TalentSearchResult,
  Wallet,
} from '@/api/types';

// ─── Profile and verification ───────────────────────────────────────────────

interface CompanyTeam {
  members: {
    memberId: string;
    name: string;
    role: 'OWNER' | 'MEMBER';
    status: 'ACTIVE' | 'SEAT_LOCKED';
    lastActiveAt: string | null;
  }[];
  invites: { id: string; name: string; email: string; expiresAt: string }[];
  seatsUsed: number;
  seatsAllowed: number;
}

const teamKey = ['company-team'] as const;

export function useCompanyTeam() {
  return useQuery({ queryKey: teamKey, queryFn: () => api.get<CompanyTeam>('/company/team') });
}

export function useTeamChanges() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: teamKey });
  return {
    invite: useMutation({
      mutationFn: (input: { email: string; name: string }) =>
        api.post('/company/team/invites', input),
      onSuccess: refresh,
    }),
    revoke: useMutation({
      mutationFn: (id: string) => api.delete(`/company/team/invites/${seg(id)}`),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (id: string) => api.delete(`/company/team/${seg(id)}`),
      onSuccess: refresh,
    }),
  };
}

export function useCompany(enabled = true) {
  return useQuery({
    queryKey: keys.company,
    queryFn: () => api.get<CompanyProfile>('/company/me'),
    enabled,
  });
}

function useCompanyRefresh() {
  const queryClient = useQueryClient();
  return (data?: CompanyProfile) => {
    if (data) queryClient.setQueryData(keys.company, data);
    void queryClient.invalidateQueries({ queryKey: keys.me });
  };
}

export function useUpdateCompany() {
  const done = useCompanyRefresh();
  return useMutation({
    mutationFn: (input: CompanyProfileInput) => api.put<CompanyProfile>('/company/me', input),
    onSuccess: done,
  });
}

/** Owner-only; the old handle keeps redirecting (HANDLE_CHANGE_TOO_SOON within 30 days). */
export function useSaveCompanyHandle() {
  const done = useCompanyRefresh();
  return useMutation({
    mutationFn: (handle: string) => api.put<CompanyProfile>('/company/me/handle', { handle }),
    onSuccess: done,
  });
}

export function useCompanyVerification(enabled = true) {
  return useQuery({
    queryKey: keys.companyVerification,
    queryFn: () => api.get<CompanyVerificationState>('/company/me/verification'),
    enabled,
  });
}

export function useSubmitVerification() {
  const queryClient = useQueryClient();
  const done = useCompanyRefresh();
  return useMutation({
    mutationFn: (input: { gstin?: string; documentMediaIds: string[] }) =>
      api.post<unknown>('/company/me/verification', input),
    onSuccess: async () => {
      void queryClient.invalidateQueries({ queryKey: keys.companyVerification });
      void queryClient.invalidateQueries({ queryKey: keys.company });
      done();
      // The onboarding step changes with the submission; the route guard reads /me.
      await queryClient.invalidateQueries({ queryKey: keys.me });
    },
    meta: { successToast: 'Submitted for review' },
  });
}

// ─── Listings ───────────────────────────────────────────────────────────────

export function useMyListings(status?: ListingStatus, type?: ListingType) {
  const query = compactQuery({ status, type, limit: 20 });
  return useCursorList<ListingSummary>(keys.listings.mine(query), (cursor) =>
    api.get<Page<ListingSummary>>('/listings/mine', { query: { ...query, cursor } })
  );
}

export function useOwnListing(id: string | undefined) {
  return useQuery({
    queryKey: keys.listings.detail(id ?? ''),
    queryFn: () => api.get<Listing>(`/listings/${seg(id ?? '')}`),
    enabled: Boolean(id),
  });
}

export function useListingPreview(id: string | undefined) {
  return useQuery({
    queryKey: keys.listings.preview(id ?? ''),
    queryFn: () => api.get<ListingPreview>(`/listings/${seg(id ?? '')}/preview`),
    enabled: Boolean(id),
  });
}

function useListingCache() {
  const queryClient = useQueryClient();
  return (listing: Listing) => {
    queryClient.setQueryData(keys.listings.detail(listing.id), listing);
    void queryClient.invalidateQueries({ queryKey: ['listings', 'mine'] });
    void queryClient.invalidateQueries({ queryKey: keys.listings.preview(listing.id) });
  };
}

export function useCreateListing() {
  const update = useListingCache();
  return useMutation({
    mutationFn: (type: ListingType) => api.post<Listing>('/listings', { type }),
    onSuccess: update,
  });
}

/** Step save; pass the current `version` (409 VERSION_CONFLICT on a stale one). */
export function usePatchListing(id: string) {
  const update = useListingCache();
  return useMutation({
    mutationFn: (patch: ListingPatch) => api.patch<Listing>(`/listings/${seg(id)}`, patch),
    onSuccess: update,
    meta: { suppressErrorToast: true },
  });
}

export function usePutRoles(id: string) {
  const update = useListingCache();
  return useMutation({
    mutationFn: (input: { version: number; roles: ListingRoleInput[] }) =>
      api.put<Listing>(`/listings/${seg(id)}/roles`, input),
    onSuccess: update,
    meta: { suppressErrorToast: true },
  });
}

export function useListingAction(id: string, action: 'submit' | 'close' | 'complete' | 'revise') {
  const update = useListingCache();
  const messages = {
    submit: 'Submitted for review',
    close: 'Listing closed',
    complete: 'Listing marked completed',
    revise: 'The post is offline while you edit',
  } as const;
  return useMutation({
    mutationFn: () => api.post<Listing>(`/listings/${seg(id)}/${action}`),
    onSuccess: update,
    meta: { successToast: messages[action] },
  });
}

// ─── Applicants and decisions ───────────────────────────────────────────────

export interface ApplicantFilters {
  status?: ApplicationStatus;
  roleId?: string;
  q?: string;
  verified?: 'true';
  city?: number;
  /** Comma-separated language codes. */
  languages?: string;
  followersMin?: number;
  followersMax?: number;
  ageMin?: number;
  ageMax?: number;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  /** Paise. */
  rateMin?: number;
  rateMax?: number;
}

export function useApplicants(
  listingId: string,
  filters: ApplicantFilters,
  options?: { enabled?: boolean }
) {
  const query = compactQuery({ ...filters, limit: 20 });
  return useCursorList<Applicant, ApplicantsPage>(
    keys.listings.applicants(listingId, query),
    (cursor) =>
      api.get<ApplicantsPage>(`/listings/${seg(listingId)}/applicants`, {
        query: { ...query, cursor },
      }),
    options
  );
}

export function useCompanyApplication(id: string | undefined) {
  return useQuery({
    queryKey: keys.applications.detail(id ?? ''),
    queryFn: () => api.get<ApplicationDetail>(`/applications/${seg(id ?? '')}`),
    enabled: Boolean(id),
  });
}

export function useCompanyTimeline(id: string | undefined) {
  return useQuery({
    queryKey: keys.applications.timeline(id ?? ''),
    queryFn: () => api.get<Items<ApplicationEvent>>(`/applications/${seg(id ?? '')}/timeline`),
    enabled: Boolean(id),
  });
}

function useApplicationUpdate() {
  const queryClient = useQueryClient();
  return (application: ApplicationDetail) => {
    queryClient.setQueryData(keys.applications.detail(application.id), application);
    void queryClient.invalidateQueries({ queryKey: keys.applications.timeline(application.id) });
    void queryClient.invalidateQueries({ queryKey: ['listings', 'applicants'] });
    void queryClient.invalidateQueries({ queryKey: ['listings', 'mine'] });
  };
}

export function useApplicationDecision(id: string, decision: 'shortlist' | 'select' | 'complete') {
  const update = useApplicationUpdate();
  const messages = {
    shortlist: 'Shortlisted',
    select: 'Selected. The talent has been notified.',
    complete: 'Marked completed',
  } as const;
  return useMutation({
    mutationFn: () => api.post<ApplicationDetail>(`/applications/${seg(id)}/${decision}`),
    onSuccess: update,
    // KYC_REQUIRED on select is explained inline by the screen.
    meta: { successToast: messages[decision], suppressErrorToast: decision === 'select' },
  });
}

export function useDeclineApplication(id: string) {
  const update = useApplicationUpdate();
  return useMutation({
    mutationFn: (reason?: string) =>
      api.post<ApplicationDetail>(`/applications/${seg(id)}/decline`, reason ? { reason } : {}),
    onSuccess: update,
    meta: { successToast: 'Application declined' },
  });
}

export function useNegotiationDecision(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { negotiationId: string; decision: 'accept' | 'decline' }) =>
      api.post<unknown>(`/negotiations/${seg(input.negotiationId)}/${input.decision}`),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: keys.applications.detail(applicationId) }),
    meta: { successToast: 'Negotiation answered' },
  });
}

/** First call marks the audition VIEWED and notifies the talent. */
export function useAuditionUrl(applicationId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['applications', 'audition', applicationId],
    queryFn: () =>
      api.get<{ auditionId: string; status: string; media: MediaView | null }>(
        `/applications/${seg(applicationId)}/audition`
      ),
    enabled,
    staleTime: 5 * 60_000,
  });
}

// ─── Talent search and shortlists ───────────────────────────────────────────

export function useTalentSearch(filters: TalentSearchFilters) {
  const query = compactQuery({ ...filters, limit: 20 });
  return useCursorList<TalentSearchResult, TalentSearchPage>(keys.talent.search(query), (cursor) =>
    api.get<TalentSearchPage>('/talent-search', { query: { ...query, cursor } })
  );
}

export function useTalentProfile(id: string | undefined) {
  return useQuery({
    queryKey: keys.talent.profile(id ?? ''),
    queryFn: () => api.get<TalentProfile>(`/talent/${seg(id ?? '')}`),
    enabled: Boolean(id),
  });
}

export function useShortlists() {
  return useQuery({
    queryKey: keys.shortlists.all,
    queryFn: () => api.get<Items<ShortlistSummary>>('/shortlists'),
  });
}

export function useShortlist(id: string | undefined) {
  return useQuery({
    queryKey: keys.shortlists.detail(id ?? ''),
    queryFn: () => api.get<ShortlistDetail>(`/shortlists/${seg(id ?? '')}`),
    enabled: Boolean(id),
  });
}

export function useCreateShortlist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api.post<ShortlistSummary>('/shortlists', { name }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.shortlists.all }),
    meta: { successToast: 'Shortlist created' },
  });
}

export function useDeleteShortlist() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/shortlists/${seg(id)}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.shortlists.all }),
    meta: { successToast: 'Shortlist deleted' },
  });
}

export function useShortlistItem() {
  const queryClient = useQueryClient();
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
      const prevAll = queryClient.getQueryData<Items<ShortlistSummary>>(keys.shortlists.all);
      const prevDetail = queryClient.getQueryData<ShortlistDetail>(
        keys.shortlists.detail(shortlistId)
      );
      if (prevAll) {
        queryClient.setQueryData<Items<ShortlistSummary>>(keys.shortlists.all, {
          items: prevAll.items.map((list) =>
            list.id === shortlistId
              ? {
                  ...list,
                  itemsCount: remove ? Math.max(0, list.itemsCount - 1) : list.itemsCount + 1,
                }
              : list
          ),
        });
      }
      if (prevDetail && remove) {
        queryClient.setQueryData<ShortlistDetail>(keys.shortlists.detail(shortlistId), {
          ...prevDetail,
          items: prevDetail.items.filter((item) => item.talentId !== talentId),
        });
      }
      return { prevAll, prevDetail };
    },
    onError: (_error: unknown, { shortlistId }: { shortlistId: string }, context) => {
      if (!context) return;
      if (context.prevAll !== undefined) {
        queryClient.setQueryData(keys.shortlists.all, context.prevAll);
      }
      if (context.prevDetail !== undefined) {
        queryClient.setQueryData(keys.shortlists.detail(shortlistId), context.prevDetail);
      }
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: keys.shortlists.all }),
    meta: {
      successToast: (_data: unknown, variables: unknown) =>
        (variables as { remove?: boolean }).remove
          ? 'Removed from shortlist'
          : 'Saved to shortlist',
    },
  });
}

// ─── Wallet and billing (read-only on mobile, purchases on the web) ─────────

export function useWallet(enabled = true) {
  return useQuery({
    queryKey: keys.wallet,
    queryFn: () => api.get<Wallet>('/credits/wallet'),
    enabled,
  });
}

export function useLedger() {
  return useCursorList<LedgerEntry>(keys.ledger, (cursor) =>
    api.get<Page<LedgerEntry>>('/credits/ledger', { query: { cursor, limit: 30 } })
  );
}

export interface CompanyDashboard {
  newApplicants: number;
  newApplicantsThisWeek: number;
  shortlisted: number;
  shortlistedListings: number;
  activeConversations: number;
  unreadReplies: number;
  views7d: number;
  viewsPrev7d: number;
  liveListing: {
    id: string;
    title: string;
    cityIds: number[];
    applyBy: string | null;
    applied: number;
    reviewed: number;
    shortlisted: number;
    selected: number;
    newSinceYesterday: number;
    recentPhotos: MediaView[];
  } | null;
}

export function useCompanyDashboard() {
  return useQuery({
    queryKey: ['company', 'dashboard'],
    queryFn: () => api.get<CompanyDashboard>('/company/dashboard'),
  });
}

export interface CurrentSubscription {
  subscription: {
    id: string;
    status: 'ACTIVE' | 'PAST_DUE';
    plan: { id: string; code: string; label: string; perks: Record<string, unknown> };
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    featuredRemaining: number;
  } | null;
  entitlements: {
    seats: number;
    exports: boolean;
    verifiedClientBadge: boolean;
    prioritySupport: boolean;
  };
}

export function useCurrentSubscription() {
  return useQuery({
    queryKey: ['billing', 'current'],
    queryFn: () => api.get<CurrentSubscription>('/billing/subscriptions/current'),
  });
}

export interface RepresentativeId {
  id: string;
  docType: 'AADHAAR' | 'PAN';
  idLast4: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reason: string | null;
}

export function useRepresentativeId() {
  return useQuery({
    queryKey: ['company', 'representative-id'],
    queryFn: () => api.get<RepresentativeId | null>('/company/me/representative-id'),
  });
}

export function useSubmitRepresentativeId() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { docType: 'AADHAAR' | 'PAN'; idLast4: string; docMediaId: string }) =>
      api.post<RepresentativeId>('/company/me/representative-id', input),
    onSuccess: (data) => queryClient.setQueryData(['company', 'representative-id'], data),
  });
}

export function useInviteTalent() {
  return useMutation({
    mutationFn: (input: { listingId: string; talentId: string; message?: string }) =>
      api.post<{ id: string }>('/invitations', input),
    meta: { suppressErrorToast: true },
  });
}

export function useBillingCatalog(enabled = true) {
  return useQuery({
    queryKey: keys.billingCatalog,
    queryFn: () => api.get<PricingCatalog>('/billing/catalog'),
    enabled,
    staleTime: 5 * 60_000,
  });
}
