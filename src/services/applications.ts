/** Applicants per listing and company-side application decisions. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Query, seg } from "@/lib/api/client";
import { compactQuery, useCursorList } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import type {
  Applicant,
  ApplicantsPage,
  ApplicationDetail,
  ApplicationEvent,
  ApplicationStatus,
  Items,
  MediaView,
} from "@/lib/api/types";

export interface ApplicantFilters {
  status?: ApplicationStatus;
  roleId?: string;
  q?: string;
  verified?: "true";
  city?: number;
  /** Comma-separated language codes. */
  languages?: string;
  followersMin?: number;
  followersMax?: number;
  ageMin?: number;
  ageMax?: number;
  gender?: "MALE" | "FEMALE" | "OTHER";
  /** Paise, on the minimum rate or else the day rate. */
  rateMin?: number;
  rateMax?: number;
}

export function useApplicants(listingId: string, filters: ApplicantFilters) {
  const query = compactQuery({ ...filters, limit: 20 }) as Query;
  return useCursorList<Applicant, ApplicantsPage>(
    keys.listings.applicants(listingId, query),
    (cursor) =>
      api.get<ApplicantsPage>(`/listings/${seg(listingId)}/applicants`, {
        query: { ...query, cursor },
      }),
  );
}

export function useApplication(id: string | undefined) {
  return useQuery({
    queryKey: keys.applications.detail(id ?? ""),
    queryFn: () => api.get<ApplicationDetail>(`/applications/${seg(id ?? "")}`),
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

function useApplicationUpdate() {
  const queryClient = useQueryClient();
  return (application: ApplicationDetail) => {
    queryClient.setQueryData(
      keys.applications.detail(application.id),
      application,
    );
    queryClient.invalidateQueries({
      queryKey: keys.applications.timeline(application.id),
    });
    queryClient.invalidateQueries({ queryKey: ["listings", "applicants"] });
    queryClient.invalidateQueries({ queryKey: ["listings", "mine"] });
  };
}

type Decision = "shortlist" | "select" | "complete";

export function useApplicationDecision(id: string, decision: Decision) {
  const update = useApplicationUpdate();
  const messages: Record<Decision, string> = {
    shortlist: "Shortlisted",
    select: "Selected",
    complete: "Marked completed",
  };
  return useMutation({
    mutationFn: () =>
      api.post<ApplicationDetail>(`/applications/${seg(id)}/${decision}`),
    onSuccess: update,
    meta: {
      successToast: messages[decision],
      // KYC_REQUIRED is explained in a dialog by the caller.
      suppressErrorToast: decision === "select",
    },
  });
}

export function useDeclineApplication(id: string) {
  const update = useApplicationUpdate();
  return useMutation({
    mutationFn: (reason?: string) =>
      api.post<ApplicationDetail>(`/applications/${seg(id)}/decline`, {
        ...(reason ? { reason } : {}),
      }),
    onSuccess: update,
    meta: { successToast: "Application declined" },
  });
}

export function useDeclineRemaining(listingId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.post<{ queued: true }>(
        `/listings/${seg(listingId)}/applicants/decline-remaining`,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["listings", "applicants"] }),
    meta: {
      successToast:
        "Declining the remaining applicants. This can take a minute.",
    },
  });
}

export function useNegotiationDecision(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      negotiationId: string;
      decision: "accept" | "decline";
    }) =>
      api.post<unknown>(
        `/negotiations/${seg(input.negotiationId)}/${input.decision}`,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: keys.applications.detail(applicationId),
      }),
    meta: { successToast: "Negotiation answered" },
  });
}

/** First call marks the audition VIEWED and notifies the talent. */
export function useAudition(applicationId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.get<{ auditionId: string; status: string; media: MediaView | null }>(
        `/applications/${seg(applicationId)}/audition`,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: keys.applications.detail(applicationId),
      }),
  });
}
