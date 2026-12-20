/** Company profile, work-email verification and business verification. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { keys } from "@/lib/api/keys";
import type {
  CompanyProfile,
  CompanyProfileInput,
  CompanyVerificationState,
  MediaView,
} from "@/lib/api/types";

interface CompanyTeam {
  members: {
    memberId: string;
    name: string;
    role: "OWNER" | "MEMBER";
    status: "ACTIVE" | "SEAT_LOCKED";
    lastActiveAt: string | null;
  }[];
  invites: { id: string; name: string; email: string; expiresAt: string }[];
  seatsUsed: number;
  seatsAllowed: number;
}

const teamKey = ["company", "team"] as const;

export function useCompanyTeam() {
  return useQuery({
    queryKey: teamKey,
    queryFn: () => api.get<CompanyTeam>("/company/team"),
  });
}

export function useTeamChanges() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: teamKey });
  return {
    invite: useMutation({
      mutationFn: (input: { email: string; name: string }) =>
        api.post("/company/team/invites", input),
      onSuccess: refresh,
      meta: { successToast: "Team invitation sent" },
    }),
    revoke: useMutation({
      mutationFn: (id: string) =>
        api.delete(`/company/team/invites/${encodeURIComponent(id)}`),
      onSuccess: refresh,
      meta: { successToast: "Invitation revoked" },
    }),
    remove: useMutation({
      mutationFn: (id: string) =>
        api.delete(`/company/team/${encodeURIComponent(id)}`),
      onSuccess: refresh,
      meta: { successToast: "Team member removed" },
    }),
  };
}

export const useCompanyActivity = () =>
  useQuery({
    queryKey: ["company", "activity"],
    queryFn: () =>
      api.get<{
        items: {
          id: string;
          kind: "APPLICATION" | "LISTING" | "UNLOCK";
          at: string;
          actorName: string | null;
          title: string | null;
          status: string | null;
          targetId: string;
        }[];
      }>("/company/activity"),
  });

export interface CompanyDashboardLiveListing {
  id: string;
  type: "COLLAB" | "CASTING";
  title: string;
  categoryCodes: string[];
  cityIds: number[];
  isRemote: boolean;
  compensationType:
    | "PAID"
    | "BARTER"
    | "AFFILIATE"
    | "REIMBURSEMENT"
    | "UNPAID"
    | null;
  budgetMinPaise: number | null;
  budgetMaxPaise: number | null;
  barterValuePaise: number | null;
  reimbursementCapPaise: number | null;
  applyBy: string | null;
  applied: number;
  reviewed: number;
  shortlisted: number;
  selected: number;
  newSinceYesterday: number;
  recentPhotos: MediaView[];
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
  liveListing: CompanyDashboardLiveListing | null;
  liveListings?: CompanyDashboardLiveListing[];
}

/** KPIs and the newest live post's pipeline in one request (cached 30 s). */
export function useCompanyDashboard() {
  return useQuery({
    queryKey: ["company", "dashboard"],
    queryFn: () => api.get<CompanyDashboard>("/company/dashboard"),
  });
}

export interface RepresentativeId {
  id: string;
  docType: "AADHAAR" | "PAN";
  idLast4: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
}

export function useRepresentativeId() {
  return useQuery({
    queryKey: ["company", "representative-id"],
    queryFn: () =>
      api.get<RepresentativeId | null>("/company/me/representative-id"),
  });
}

export function useSubmitRepresentativeId() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      docType: "AADHAAR" | "PAN";
      idLast4: string;
      docMediaId: string;
    }) => api.post<RepresentativeId>("/company/me/representative-id", input),
    onSuccess: (data) =>
      queryClient.setQueryData(["company", "representative-id"], data),
    meta: { successToast: "Sent for review" },
  });
}

export function useCompany(enabled = true) {
  return useQuery({
    queryKey: keys.company,
    queryFn: () => api.get<CompanyProfile>("/company/me"),
    enabled,
    staleTime: 60_000,
  });
}

function useCompanyInvalidation() {
  const queryClient = useQueryClient();
  return (data?: CompanyProfile) => {
    if (data) queryClient.setQueryData(keys.company, data);
    queryClient.invalidateQueries({ queryKey: keys.me });
    queryClient.invalidateQueries({ queryKey: keys.onboarding });
  };
}

export function useUpdateCompany() {
  const done = useCompanyInvalidation();
  return useMutation({
    mutationFn: (input: CompanyProfileInput) =>
      api.put<CompanyProfile>("/company/me", input),
    onSuccess: done,
    meta: { successToast: "Company profile saved" },
  });
}

/** Owner-only; the old handle keeps redirecting (HANDLE_CHANGE_TOO_SOON within 30 days). */
export function useSaveCompanyHandle() {
  const done = useCompanyInvalidation();
  return useMutation({
    mutationFn: (handle: string) =>
      api.put<CompanyProfile>("/company/me/handle", { handle }),
    onSuccess: done,
    meta: { successToast: "Handle saved" },
  });
}

export function useCompanyVerification(enabled = true) {
  return useQuery({
    queryKey: keys.companyVerification,
    queryFn: () =>
      api.get<CompanyVerificationState>("/company/me/verification"),
    enabled,
  });
}

export function useSubmitVerification() {
  const queryClient = useQueryClient();
  const done = useCompanyInvalidation();
  return useMutation({
    mutationFn: (input: { gstin?: string; documentMediaIds: string[] }) =>
      api.post<unknown>("/company/me/verification", input),
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: keys.companyVerification });
      queryClient.invalidateQueries({ queryKey: keys.company });
      done();
      // The onboarding step changes with the submission; route guards read /me.
      await queryClient.invalidateQueries({ queryKey: keys.me });
    },
    meta: { successToast: "Submitted for review" },
  });
}
