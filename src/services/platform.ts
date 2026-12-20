/**
 * Leadership data layer: insights, system health, errors, platform events,
 * audit trail, member timeline and the platform controls (banners, catalog,
 * offensive terms, app config). The API enforces every permission.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Query, seg } from "@/lib/api/client";
import { compactQuery, useCursorList } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import type {
  AdminAppConfig,
  AuditLogRow,
  AuthEventRow,
  BannerInput,
  BannerRow,
  CatalogKind,
  CatalogRow,
  FailedJob,
  FeatureFlags,
  Items,
  LocalizedLabels,
  OffensiveTerm,
  Page,
  QueueStat,
  RateBenchmark,
} from "@/lib/api/types";

const platformKeys = {
  insight: (view: string, days: number) =>
    ["admin", "insights", view, days] as const,
  health: ["admin", "system", "health"] as const,
  errors: ["admin", "system", "errors"] as const,
  queues: ["admin", "queues"] as const,
  banners: ["admin", "banners"] as const,
  catalog: (kind: string) => ["admin", "catalog", kind] as const,
  benchmarks: ["admin", "benchmarks"] as const,
  terms: ["admin", "offensive-terms"] as const,
  appConfig: ["admin", "app-config"] as const,
};

// ─── Insights ────────────────────────────────────────────────────────────────

interface Actives {
  dau: number;
  wau: number;
  wauPrevious: number;
  mau: number;
  mauPrevious: number;
  lapsed: number;
  averageDaily: number;
  percent: number | null;
}

export interface CohortRow {
  cohort: string;
  size: number;
  weeks: (number | null)[];
}

export interface FunnelStep {
  key: string;
  value: number;
  fromStart: number | null;
}

export interface Insights {
  engagement: {
    trackingSince: string | null;
    all: Actives;
    talent: Actives;
    company: Actives;
    daily: { day: string; talent: number; company: number }[];
    clients: { client: string; members: number }[];
    lastSeen: {
      audience: string;
      d7: number;
      d30: number;
      d90: number;
      older: number;
      never: number;
    }[];
    devices: {
      platform: string;
      version: string;
      devices: number;
      push: number;
    }[];
  };
  retention: {
    trackingSince: string | null;
    weeks: number;
    talent: CohortRow[];
    company: CohortRow[];
  };
  funnels: {
    talent: FunnelStep[];
    company: FunnelStep[];
    unfinished: {
      audience: string;
      step: string;
      members: number;
      stuck: number;
    }[];
    otp: {
      requested: number;
      verified: number;
      failed: number;
      successRate: number | null;
    };
  };
  marketplace: {
    posts: {
      type: string;
      published: number;
      withApplicants: number;
      withApplicantsRate: number | null;
      filled: number;
      fillRate: number | null;
      applicationsPerPost: number;
      medianHoursToFirstApplicant: number | null;
    }[];
    views: number;
    staleLivePosts: {
      id: string;
      title: string;
      company: string;
      publishedAt: string;
    }[];
    applications: {
      total: number;
      opened: number;
      openedRate: number | null;
      decidedRate: number | null;
      selectedRate: number | null;
      withdrawnRate: number | null;
      medianHoursToOpen: number | null;
    };
    chat: {
      unlocked: number;
      replyRate: number | null;
      refundRate: number | null;
      contactFlagged: number;
      medianHoursToReply: number | null;
    };
    invitations: {
      sent: number;
      acceptRate: number | null;
      byStatus: { status: string; count: number }[];
    };
    deals: {
      confirmed: number;
      valuePaise: number;
      previousValuePaise: number;
      negotiations: number;
      negotiationAcceptRate: number | null;
    };
    categories: {
      code: string;
      talent: number;
      posts: number;
      applications: number;
    }[];
  };
  revenue: {
    grossPaise: number;
    netPaise: number;
    previousNetPaise: number;
    refundedPaise: number;
    refundRate: number | null;
    byKind: { kind: string; channel: string; orders: number; net: number }[];
    checkout: {
      paid: number;
      failed: number;
      abandoned: number;
      attempts: number;
      successRate: number | null;
      failureReasons: { reason: string; orders: number }[];
    };
    subscriptions: {
      active: number;
      pastDue: number;
      cancelling: number;
      started: number;
      ended: number;
      mrrPaise: number;
      churnRate: number | null;
    };
    customers: {
      payers: number;
      firstTime: number;
      repeat: number;
      netPerPayerPaise: number | null;
      paidConversion: number | null;
    };
    credits: {
      outstanding: number;
      byReason: { reason: string; credits: number }[];
    };
    topCompanies: {
      memberId: string;
      company: string;
      netPaise: number;
      orders: number;
      creditBalance: number;
      lastPaidAt: string;
    }[];
  };
  adoption: {
    base: { TALENT: number; COMPANY: number; BOTH: number };
    features: {
      key: string;
      audience: "TALENT" | "COMPANY" | "BOTH";
      users: number;
      previous: number;
      adoption: number | null;
    }[];
  };
  operations: {
    queues: {
      queue: string;
      closed: number;
      rejectedRate: number | null;
      onTimeRate: number | null;
      medianHours: number | null;
      p90Hours: number | null;
      backlog: number;
      oldestHours: number | null;
    }[];
    support: {
      opened: number;
      answeredRate: number | null;
      medianFirstReplyHours: number | null;
    };
    staff: {
      id: string;
      name: string;
      role: string;
      decisions: number;
      support: number;
      views: number;
      changes: number;
      lastAt: string;
    }[];
    safety: Record<string, number>;
    reportReasons: { reason: string; count: number }[];
  };
}

export type InsightView = keyof Insights;

export function useInsight<V extends InsightView>(view: V, days: number) {
  return useQuery({
    queryKey: platformKeys.insight(view, days),
    queryFn: () =>
      api.get<Insights[V] & { generatedAt: string; days: number }>(
        `/admin/insights/${seg(view)}`,
        { query: { days } },
      ),
    staleTime: 60_000,
  });
}

export interface ListingPerformance {
  views: number;
  applications: number;
  opened: number;
  shortlisted: number;
  selected: number;
  declined: number;
  withdrawn: number;
  auditions: number;
  unlocks: number;
  invitations: number;
  invitations_accepted: number;
}

export function useListingPerformance(id: string) {
  return useQuery({
    queryKey: ["admin", "listings", "performance", id],
    queryFn: () =>
      api.get<ListingPerformance>(`/admin/listings/${seg(id)}/performance`),
  });
}

// ─── System ──────────────────────────────────────────────────────────────────

export interface SystemAlert {
  key: string;
  severity: "critical" | "warning" | "info";
  title: string;
  href: string;
}

export interface SystemHealth {
  generatedAt: string;
  alerts: SystemAlert[];
  services: {
    database: boolean;
    storage: boolean;
    databaseTimezone: string;
    redisCache: boolean;
    redisQueue: boolean;
    workerLastSeenMinutes: number | null;
  };
  outbox: { pending: number; lagMinutes: number };
  media: { stuck: number; failed24h: number };
  deliveries: {
    channel: string;
    status: string;
    count: number;
    costPaise: number;
  }[];
  providers: { otp: string; payments: string; storage: string };
  featureFlags: FeatureFlags;
  schedules: { job: string; every: string }[];
}

export function useSystemHealth(enabled = true) {
  return useQuery({
    queryKey: platformKeys.health,
    queryFn: () => api.get<SystemHealth>("/admin/system/health"),
    refetchInterval: 300_000,
    enabled,
  });
}

export interface SystemErrorRow {
  fingerprint: string;
  source: "API" | "JOB" | string;
  location: string;
  name: string;
  code: string | null;
  message: string;
  count: number;
  firstSeenAt: string;
  lastSeenAt: string;
  lastRequestId: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export function useSystemErrors(
  filters: {
    status: "open" | "resolved";
    source?: "API" | "JOB";
    limit?: number;
  },
  enabled = true,
) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<SystemErrorRow>(
    [...platformKeys.errors, query],
    (cursor) =>
      api.get<Page<SystemErrorRow>>("/admin/system/errors", {
        query: { ...query, cursor },
      }),
    { enabled, refetchInterval: 300_000 },
  );
}

export function useResolveSystemError() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (fingerprint: string) =>
      api.post<{ fingerprint: string; resolved: boolean }>(
        `/admin/system/errors/${seg(fingerprint)}/resolve`,
        {},
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: platformKeys.errors });
      queryClient.invalidateQueries({ queryKey: platformKeys.health });
    },
    meta: { successToast: "Error marked as resolved" },
  });
}

export function useQueues(enabled = true) {
  return useQuery({
    queryKey: platformKeys.queues,
    queryFn: () => api.get<Items<QueueStat>>("/admin/queues"),
    refetchInterval: 300_000,
    enabled,
  });
}

export function useFailedJobs(queue: string | null, enabled = true) {
  return useQuery({
    queryKey: [...platformKeys.queues, "failed", queue],
    queryFn: () =>
      api.get<Items<FailedJob>>(`/admin/queues/${seg(queue ?? "")}/failed`),
    enabled: enabled && Boolean(queue),
  });
}

export function useRetryJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ queue, jobId }: { queue: string; jobId: string }) =>
      api.post<{ queue: string; jobId: string; retried: boolean }>(
        `/admin/queues/${seg(queue)}/jobs/${seg(jobId)}/retry`,
        {},
      ),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: platformKeys.queues });
      queryClient.invalidateQueries({
        queryKey: [...platformKeys.queues, "failed", vars.queue],
      });
      queryClient.invalidateQueries({ queryKey: platformKeys.health });
    },
    meta: { successToast: "Job queued for retry" },
  });
}

export interface PlatformEvent {
  id: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  createdAt: string;
  publishedAt: string | null;
}

export function usePlatformEvents(filters: {
  type?: string;
  aggregateId?: string;
  limit?: number;
}) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<PlatformEvent>(
    ["admin", "system", "events", query],
    (cursor) =>
      api.get<Page<PlatformEvent>>("/admin/system/events", {
        query: { ...query, cursor },
      }),
  );
}

// ─── Logs ────────────────────────────────────────────────────────────────────

export interface AuditFilters {
  actorId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  requestId?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export function useAuditLogs(filters: AuditFilters) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<AuditLogRow>(["admin", "audit", query], (cursor) =>
    api.get<Page<AuditLogRow>>("/admin/audit-logs", {
      query: { ...query, cursor },
    }),
  );
}

export const ACTIVITY_KINDS = [
  "ACCOUNT",
  "ACTIVITY",
  "VERIFICATION",
  "APPLICATION",
  "POST",
  "INVITATION",
  "CHAT",
  "CREDITS",
  "PAYMENT",
  "SAFETY",
  "SUPPORT",
] as const;

export interface MemberActivity {
  at: string;
  key: string;
  kind: (typeof ACTIVITY_KINDS)[number];
  title: string;
  detail: string | null;
  href: string | null;
}

/** Reading a member's activity is audited. */
export function useMemberActivity(memberId: string, kind?: string, limit = 25) {
  const query = compactQuery({ kind, limit }) as Query;
  return useCursorList<MemberActivity>(
    ["admin", "users", "activity", memberId, query],
    (cursor) =>
      api.get<Page<MemberActivity>>(`/admin/users/${seg(memberId)}/activity`, {
        query: { ...query, cursor },
      }),
  );
}

// ─── Banners ─────────────────────────────────────────────────────────────────

export function useBanners() {
  return useQuery({
    queryKey: platformKeys.banners,
    queryFn: () => api.get<Items<BannerRow>>("/admin/banners"),
  });
}

export function useBannerCrud() {
  const queryClient = useQueryClient();
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: platformKeys.banners });
  const save = useMutation({
    mutationFn: (input: { id?: string; body: BannerInput }) =>
      input.id
        ? api.put<unknown>(`/admin/banners/${seg(input.id)}`, input.body)
        : api.post<unknown>("/admin/banners", input.body),
    onSuccess,
    meta: { successToast: "Banner saved" },
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api.delete<unknown>(`/admin/banners/${seg(id)}`),
    onSuccess,
    meta: { successToast: "Banner removed" },
  });
  return { save, remove };
}

// ─── Catalog ─────────────────────────────────────────────────────────────────

export interface CatalogItemInput {
  code?: string;
  labels: LocalizedLabels;
  sort: number;
  active: boolean;
  kind?: "TALENT" | "COMPANY";
  track?: "CREATOR" | "CASTING" | "BOTH";
  state?: string;
  stateCode?: string;
}

export function useAdminCatalog(kind: CatalogKind) {
  return useQuery({
    queryKey: platformKeys.catalog(kind),
    queryFn: () => api.get<Items<CatalogRow>>(`/admin/catalog/${seg(kind)}`),
  });
}

export function useCatalogCrud(kind: CatalogKind) {
  const queryClient = useQueryClient();
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: platformKeys.catalog(kind) });
  const save = useMutation({
    mutationFn: (input: { id?: string | number; body: CatalogItemInput }) =>
      input.id !== undefined
        ? api.put<unknown>(
            `/admin/catalog/${seg(kind)}/${seg(String(input.id))}`,
            input.body,
          )
        : api.post<unknown>(`/admin/catalog/${seg(kind)}`, input.body),
    onSuccess,
    meta: { successToast: "Catalog item saved" },
  });
  const deactivate = useMutation({
    mutationFn: (id: string | number) =>
      api.delete<unknown>(`/admin/catalog/${seg(kind)}/${seg(String(id))}`),
    onSuccess,
    meta: { successToast: "Catalog item deactivated" },
  });
  return { save, deactivate };
}

export function usePublishDisclosure() {
  return useMutation({
    mutationFn: (input: { code: string; body: LocalizedLabels }) =>
      api.post<unknown>("/admin/disclosures", input),
    meta: { successToast: "New disclosure version published" },
  });
}

export function useRateBenchmarks() {
  return useQuery({
    queryKey: platformKeys.benchmarks,
    queryFn: () => api.get<Items<RateBenchmark>>("/admin/rate-benchmarks"),
  });
}

export function useBenchmarkCrud() {
  const queryClient = useQueryClient();
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: platformKeys.benchmarks });
  const save = useMutation({
    mutationFn: (input: Omit<RateBenchmark, "id">) =>
      api.put<unknown>("/admin/rate-benchmarks", input),
    onSuccess,
    meta: { successToast: "Benchmark saved" },
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api.delete<unknown>(`/admin/rate-benchmarks/${seg(id)}`),
    onSuccess,
    meta: { successToast: "Benchmark deleted" },
  });
  return { save, remove };
}

// ─── Offensive terms ─────────────────────────────────────────────────────────

export function useOffensiveTerms() {
  return useQuery({
    queryKey: platformKeys.terms,
    queryFn: () => api.get<Items<OffensiveTerm>>("/admin/offensive-terms"),
  });
}

export type TermInput = Omit<OffensiveTerm, "id" | "createdAt">;

export function useTermCrud() {
  const queryClient = useQueryClient();
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: platformKeys.terms });
  const save = useMutation({
    mutationFn: (input: TermInput) =>
      api.post<unknown>("/admin/offensive-terms", input),
    onSuccess,
    meta: { suppressSuccessToast: true },
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api.delete<unknown>(`/admin/offensive-terms/${seg(id)}`),
    onSuccess,
    meta: { successToast: "Term deleted" },
  });
  return { save, remove };
}

// ─── App config ──────────────────────────────────────────────────────────────

export function useAdminAppConfig() {
  return useQuery({
    queryKey: platformKeys.appConfig,
    queryFn: () => api.get<AdminAppConfig>("/admin/app-config"),
    // The form is filled from this; a background refetch must not undo edits.
    refetchOnWindowFocus: false,
  });
}

export function useSaveAppConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AdminAppConfig) =>
      api.put<AdminAppConfig>("/admin/app-config", input),
    onSuccess: (data) => {
      queryClient.setQueryData(platformKeys.appConfig, data);
      queryClient.invalidateQueries({ queryKey: keys.appConfig });
      queryClient.invalidateQueries({ queryKey: platformKeys.health });
    },
    meta: { successToast: "App configuration saved" },
  });
}

export interface AuthEventFilters {
  type?: string;
  memberId?: string;
  ip?: string;
  from?: string;
  to?: string;
  limit?: number;
}

/** Sign-in and security trail (180 days), newest first. */
export function useAuthEvents(filters: AuthEventFilters) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<AuthEventRow>(
    ["admin", "auth-events", query],
    (cursor) =>
      api.get<Page<AuthEventRow>>("/admin/auth-events", {
        query: { ...query, cursor },
      }),
  );
}
