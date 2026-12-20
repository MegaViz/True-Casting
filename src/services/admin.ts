/**
 * Admin panel data layer (`/api/v1/admin/*`). The API enforces roles and
 * permissions on every route; hiding UI by permission is a convenience only.
 */
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api, type Query, seg } from "@/lib/api/client";
import { compactQuery, useCursorList } from "@/lib/api/hooks";
import { keys } from "@/lib/api/keys";
import type {
  AccountType,
  AdminBillingSummary,
  AdminDashboard,
  AdminLedgerEntry,
  AdminListingRow,
  AdminOrder,
  AdminPayment,
  AdminReportDetail,
  AdminSection,
  AdminUserDetail,
  AdminUserRow,
  AnalyticsSeries,
  CreditPackRow,
  Items,
  LedgerReason,
  Listing,
  ListingStatus,
  ListingType,
  LocalizedLabels,
  MediaView,
  OrderStatus,
  Page,
  PlanRow,
  PricingSettings,
  PromotionProductRow,
  Report,
  ReportAction,
  ReportStatus,
  SecurityPolicy,
  StaffInvite,
  StaffMember,
  StaffPermissions,
  StaffRoleRow,
  VerificationDetail,
  VerificationQueueItem,
  VerificationType,
} from "@/lib/api/types";

/** Rows an export stops at; the screen says so when it is reached. */
export const EXPORT_LIMIT = 5000;

/** Every page of a cursor list for a CSV export, up to `EXPORT_LIMIT` rows. */
export async function fetchAllPages<T>(
  path: string,
  query: Query,
): Promise<{ items: T[]; capped: boolean }> {
  const items: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await api.get<Page<T>>(path, {
      query: { ...query, limit: 100, cursor },
    });
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && items.length < EXPORT_LIMIT);
  return {
    items: items.slice(0, EXPORT_LIMIT),
    capped: Boolean(cursor) || items.length > EXPORT_LIMIT,
  };
}

// ─── Search ──────────────────────────────────────────────────────────────────

/** Header search; the API returns only the groups the caller may open. */
export function useAdminSearch(q: string) {
  return useQuery({
    queryKey: ["admin", "search", q],
    queryFn: () =>
      api.get<{
        users: {
          id: string;
          name: string;
          accountType: AccountType | null;
          status: string;
        }[];
        reports: {
          id: string;
          reason: string;
          status: string;
          priority: number;
        }[];
        payments: {
          id: string;
          status: string;
          totalPaise: number;
          companyName: string;
          invoiceNumber: string | null;
        }[];
        listings: { id: string; title: string; status: string }[];
      }>("/admin/search", { query: { q } }),
    enabled: q.length >= 2,
    staleTime: 30_000,
  });
}

// ─── Staff profile ───────────────────────────────────────────────────────────

export function useStaffProfile() {
  return useQuery({
    queryKey: ["admin", "me"],
    queryFn: () =>
      api.get<{ email: string | null; phone: string | null }>("/admin/me"),
  });
}

export function useUpdateStaffPhone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (phone: string | null) =>
      api.patch<{ email: string | null; phone: string | null }>("/admin/me", {
        phone,
      }),
    onSuccess: (data) => queryClient.setQueryData(["admin", "me"], data),
    meta: { successToast: "Phone saved" },
  });
}

/** Sends a 6-digit code to the new address; a taken address gets the same answer. */
export function useStartStaffEmail() {
  return useMutation({
    mutationFn: (input: { newEmail: string }) =>
      api.post<{ expiresIn: number }>("/admin/me/email", input),
    meta: { successToast: "Code sent to the new address" },
  });
}

export function useConfirmStaffEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      api.post<unknown>("/admin/me/email/confirm", { code }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "me"] });
      queryClient.invalidateQueries({ queryKey: keys.me });
    },
    meta: { successToast: "Work email changed" },
  });
}

// ─── Shell ───────────────────────────────────────────────────────────────────

export function useStaffPermissions(enabled = true) {
  return useQuery({
    queryKey: keys.admin.permissions,
    queryFn: () => api.get<StaffPermissions>("/admin/me/permissions"),
    enabled,
    staleTime: 5 * 60_000,
  });
}

export function useAdminDashboard() {
  return useQuery({
    queryKey: keys.admin.dashboard,
    queryFn: () => api.get<AdminDashboard>("/admin/dashboard"),
    refetchOnWindowFocus: true,
  });
}

// ─── Verifications ───────────────────────────────────────────────────────────

export function useVerificationQueue(
  type: VerificationType,
  filters: {
    /** Absent: every status. */
    status?: "PENDING" | "APPROVED" | "REJECTED";
    q?: string;
    sort?: "oldest" | "newest";
    limit?: number;
  },
  enabled = true,
) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<VerificationQueueItem>(
    keys.admin.verifications(type, query),
    (cursor) =>
      api.get<Page<VerificationQueueItem>>(
        `/admin/verifications/${seg(type)}`,
        { query: { ...query, cursor } },
      ),
    { enabled },
  );
}

export function useVerificationDetail(type: VerificationType, id: string) {
  return useQuery({
    queryKey: keys.admin.verification(type, id),
    queryFn: () =>
      api.get<VerificationDetail>(
        `/admin/verifications/${seg(type)}/${seg(id)}`,
      ),
    // Document links live 60 s; never serve stale ones from cache.
    staleTime: 0,
    gcTime: 0,
  });
}

export function useVerificationDecision(type: VerificationType, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { decision: "approve" | "reject"; reason?: string }) =>
      api.post<unknown>(
        `/admin/verifications/${seg(type)}/${seg(id)}/${input.decision}`,
        input.decision === "reject" ? { reason: input.reason } : {},
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "verifications"] });
      queryClient.invalidateQueries({ queryKey: keys.admin.dashboard });
    },
    meta: {
      successToast: (_d, v) =>
        (v as { decision: string }).decision === "approve"
          ? "Approved"
          : "Rejected",
    },
  });
}

/** Fresh 60-second link for one document (audited server-side). */
export function viewDocument(mediaId: string) {
  return api.get<MediaView>(`/admin/media/${seg(mediaId)}/view`);
}

/** Signed guardian consent, generated on request; the view is audited. */
export function consentPdf(talentId: string) {
  return api.get<{ fileName: string; contentBase64: string }>(
    `/admin/verifications/minors/${seg(talentId)}/consent.pdf`,
  );
}

// ─── Listings ────────────────────────────────────────────────────────────────

export function useAdminListings(filters: {
  status: ListingStatus;
  type?: ListingType;
  limit?: number;
}) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<AdminListingRow>(keys.admin.listings(query), (cursor) =>
    api.get<Page<AdminListingRow>>("/admin/listings", {
      query: { ...query, cursor },
    }),
  );
}

export function useAdminListing(id: string) {
  return useQuery({
    queryKey: keys.admin.listing(id),
    queryFn: () => api.get<Listing>(`/admin/listings/${seg(id)}`),
  });
}

export function useListingModeration(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      action: "approve" | "reject" | "remove" | "feature";
      reason?: string;
      days?: number;
    }) => {
      const body =
        input.action === "approve"
          ? {}
          : input.action === "feature"
            ? { days: input.days, reason: input.reason || undefined }
            : { reason: input.reason };
      return api.post<unknown>(
        `/admin/listings/${seg(id)}/${input.action}`,
        body,
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "listings"] });
      queryClient.invalidateQueries({ queryKey: keys.admin.dashboard });
    },
    meta: { successToast: "Listing updated" },
  });
}

// ─── Reports ─────────────────────────────────────────────────────────────────

export interface AdminReportsPage extends Page<Report> {
  counts?: { autoFlag: number; user: number };
}

export function useAdminReports(
  filters: {
    status?: ReportStatus | "ALL";
    /** One source, or several separated by commas. */
    source?: string;
    priority?: number;
    q?: string;
    sort?: "priority" | "newest" | "oldest";
    limit?: number;
  },
  enabled = true,
) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<Report, AdminReportsPage>(
    keys.admin.reports(query),
    (cursor) =>
      api.get<AdminReportsPage>("/admin/reports", {
        query: { ...query, cursor },
      }),
    { enabled },
  );
}

export function useAdminReport(id: string) {
  return useQuery({
    queryKey: keys.admin.report(id),
    queryFn: () => api.get<AdminReportDetail>(`/admin/reports/${seg(id)}`),
    staleTime: 0,
  });
}

export function useReportAction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (
      input:
        | { kind: "assign" }
        | { kind: "start" }
        | {
            kind: "resolve";
            action: ReportAction;
            note: string;
            suspendDays?: number;
          },
    ) => {
      if (input.kind === "resolve") {
        const { kind: _kind, ...body } = input;
        return api.post<unknown>(`/admin/reports/${seg(id)}/resolve`, body);
      }
      return api.post<unknown>(`/admin/reports/${seg(id)}/${input.kind}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "reports"] });
      queryClient.invalidateQueries({ queryKey: keys.admin.dashboard });
    },
    meta: { successToast: "Report updated" },
  });
}

// ─── Users ───────────────────────────────────────────────────────────────────

export interface AdminUserFilters {
  q?: string;
  type?: "TALENT" | "COMPANY" | "STAFF";
  status?: string;
  city?: number;
  verified?: "true" | "false";
  limit?: number;
}

export function useAdminUsers(filters: AdminUserFilters) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<AdminUserRow>(keys.admin.users(query), (cursor) =>
    api.get<Page<AdminUserRow>>("/admin/users", {
      query: { ...query, cursor },
    }),
  );
}

export function useAdminUser(id: string) {
  return useQuery({
    queryKey: keys.admin.user(id),
    queryFn: () => api.get<AdminUserDetail>(`/admin/users/${seg(id)}`),
    staleTime: 0,
  });
}

export type UserAction =
  | "warn"
  | "suspend"
  | "block"
  | "reactivate"
  | "revoke-sessions";

export function useUserAction(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      action: UserAction;
      reason: string;
      days?: number;
    }) =>
      api.post<unknown>(`/admin/users/${seg(id)}/${input.action}`, {
        reason: input.reason,
        ...(input.action === "suspend" && input.days
          ? { days: input.days }
          : {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.admin.user(id) });
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    meta: { successToast: "Action recorded" },
  });
}

// ─── Payments and credits ────────────────────────────────────────────────────

export interface AdminOrderFilters {
  status?: OrderStatus;
  companyId?: string;
  /** Company name or invoice number. */
  q?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export function useAdminOrders(filters: AdminOrderFilters) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<AdminOrder>(keys.admin.orders(query), (cursor) =>
    api.get<Page<AdminOrder>>("/admin/orders", {
      query: { ...query, cursor },
    }),
  );
}

/** Pack, plan and promotion sales of a period (IST days). */
export function useBillingSummary(from: string, to: string) {
  return useQuery({
    queryKey: ["admin", "billing-summary", from, to],
    queryFn: () =>
      api.get<AdminBillingSummary>("/admin/billing/summary", {
        query: { from, to },
      }),
    enabled: Boolean(from && to && from <= to),
  });
}

/** Five-minute invoice PDF link; the view is audited. */
export function adminInvoicePdf(invoiceId: string) {
  return api.get<{ invoiceNumber: string; url: string }>(
    `/admin/invoices/${seg(invoiceId)}/pdf`,
  );
}

export function useAdminPayments() {
  return useCursorList<AdminPayment>(keys.admin.payments, (cursor) =>
    api.get<Page<AdminPayment>>("/admin/payments", {
      query: { cursor, limit: 25 },
    }),
  );
}

export interface AdminLedgerFilters {
  companyId?: string;
  /** Company name. */
  q?: string;
  movement?: "IN" | "OUT";
  reason?: LedgerReason;
  from?: string;
  to?: string;
  limit?: number;
}

/** Credit movements of every company, or of one. */
export function useAdminLedger(filters: AdminLedgerFilters) {
  const query = compactQuery({ limit: 25, ...filters }) as Query;
  return useCursorList<AdminLedgerEntry>(
    [...keys.admin.ledger, query],
    (cursor) =>
      api.get<Page<AdminLedgerEntry>>("/admin/credits/ledger", {
        query: { ...query, cursor },
      }),
  );
}

export function useAdjustCredits() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { companyId: string; delta: number; reason: string }) =>
      api.post<{ balance: number; ledgerId: string | null }>(
        "/admin/credits/adjust",
        input,
      ),
    onSuccess: (_data, input) => {
      queryClient.invalidateQueries({
        queryKey: keys.admin.ledger,
      });
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    meta: { successToast: "Credits adjusted" },
  });
}

export function useRefundOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) =>
      api.post<unknown>(`/admin/orders/${seg(orderId)}/refund`),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["admin", "orders"] }),
    meta: { successToast: "Refund requested" },
  });
}

// ─── Pricing ─────────────────────────────────────────────────────────────────

export interface PackInput {
  code: string;
  labels: LocalizedLabels;
  credits: number;
  pricePaise: number;
  active: boolean;
  sort: number;
  validFrom?: string | null;
  validTo?: string | null;
  isPopular?: boolean;
}

export interface PlanInput {
  code: string;
  labels: LocalizedLabels;
  pricePaise: number;
  interval: PlanRow["interval"];
  creditsPerPeriod: number;
  featuredListingsPerPeriod: number;
  perks?: Record<string, string | number | boolean>;
  active: boolean;
  sort: number;
}

export function usePromotionProducts() {
  return useQuery({
    queryKey: ["admin", "promotion-products"],
    queryFn: () =>
      api.get<Items<PromotionProductRow>>("/admin/promotion-products"),
  });
}

export function useSavePromotionProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code, ...body }: PromotionProductRow) =>
      api.put<PromotionProductRow>(`/admin/promotion-products/${seg(code)}`, {
        labels: body.labels,
        days: body.days,
        pricePaise: body.pricePaise,
        active: body.active,
        sort: body.sort,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["admin", "promotion-products"],
      });
      queryClient.invalidateQueries({ queryKey: keys.billing.catalog });
    },
    meta: { successToast: "Promotion saved" },
  });
}

export function useRevenueTarget() {
  return useQuery({
    queryKey: ["admin", "revenue-target"],
    queryFn: () =>
      api.get<{ revenueTargetPaise: number | null }>("/admin/revenue-target"),
  });
}

export function useSaveRevenueTarget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (paise: number | null) =>
      api.put<{ revenueTargetPaise: number | null }>("/admin/revenue-target", {
        paise,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "revenue-target"] });
      queryClient.invalidateQueries({ queryKey: keys.admin.dashboard });
    },
    meta: { successToast: "Revenue target saved" },
  });
}

export function useCreditPacks() {
  return useQuery({
    queryKey: keys.admin.packs,
    queryFn: () => api.get<Items<CreditPackRow>>("/admin/credit-packs"),
  });
}

export function usePlans() {
  return useQuery({
    queryKey: keys.admin.plans,
    queryFn: () => api.get<Items<PlanRow>>("/admin/plans"),
  });
}

function useCrud<TInput>(
  path: string,
  listKey: readonly unknown[],
  noun: string,
) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: listKey });
  const save = useMutation({
    mutationFn: (input: { id?: string; body: TInput }) =>
      input.id
        ? api.put<unknown>(`${path}/${seg(input.id)}`, input.body)
        : api.post<unknown>(path, input.body),
    onSuccess: invalidate,
    meta: { successToast: `${noun} saved` },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete<unknown>(`${path}/${seg(id)}`),
    onSuccess: invalidate,
    meta: { successToast: `${noun} removed` },
  });
  return { save, remove };
}

export const usePackCrud = () =>
  useCrud<PackInput>("/admin/credit-packs", keys.admin.packs, "Credit pack");
export const usePlanCrud = () =>
  useCrud<PlanInput>("/admin/plans", keys.admin.plans, "Plan");

export function usePricingSettings() {
  return useQuery({
    queryKey: keys.admin.pricing,
    queryFn: () => api.get<PricingSettings>("/admin/pricing-settings"),
  });
}

/** Keys are the API's snake_case setting names. */
export function useSavePricingSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Record<string, number | string>) =>
      api.put<PricingSettings>("/admin/pricing-settings", input),
    onSuccess: (data) => queryClient.setQueryData(keys.admin.pricing, data),
    meta: { successToast: "Pricing settings saved" },
  });
}

// ─── Analytics ───────────────────────────────────────────────────────────────

export const ANALYTICS_METRICS = [
  "signups",
  "listings_created",
  "listings_published",
  "applications",
  "selections",
  "unlocks",
  "refunds",
  "credits_sold",
  "revenue_paise",
  "reports_opened",
  "reports_resolved",
  "shortlists",
  "applications_by_city",
  "selections_by_city",
  "verification_turnaround_minutes",
  "active_members",
  "active_by_client",
  "listing_views",
  "messages",
  "invitations",
  "negotiations",
  "support_opened",
  "deletion_requests",
  "refunded_paise",
  "mrr_paise",
  "active_subscriptions",
  "credits_outstanding",
  "live_listings",
  "otp_requested",
  "otp_verified",
  "otp_failed",
  "errors",
] as const;

/** Levels, not flows: adding up their daily values would be meaningless. */
export const LEVEL_METRICS: readonly string[] = [
  "verification_turnaround_minutes",
  "active_members",
  "active_by_client",
  "mrr_paise",
  "active_subscriptions",
  "credits_outstanding",
  "live_listings",
];

export function useAnalytics(metric: string, from: string, to: string) {
  return useQuery({
    queryKey: keys.admin.analytics(metric, from, to),
    queryFn: () =>
      api.get<AnalyticsSeries>("/admin/analytics", {
        query: { metric, from, to },
      }),
    enabled: Boolean(metric && from && to && from <= to),
  });
}

/** Several metrics over one range, keyed by metric name. */
export function useAnalyticsSet(
  metrics: readonly string[],
  from: string,
  to: string,
) {
  const queries = useQueries({
    queries: metrics.map((metric) => ({
      queryKey: keys.admin.analytics(metric, from, to),
      queryFn: () =>
        api.get<AnalyticsSeries>("/admin/analytics", {
          query: { metric, from, to },
        }),
    })),
  });
  return {
    isLoading: queries.some((q) => q.isLoading),
    error: queries.find((q) => q.error)?.error ?? null,
    refetch: () => Promise.all(queries.map((q) => q.refetch())),
    data: Object.fromEntries(
      metrics.map((metric, i) => [metric, queries[i].data?.series ?? []]),
    ),
  };
}

// ─── Team ────────────────────────────────────────────────────────────────────

export function useTeam() {
  return useQuery({
    queryKey: keys.admin.team,
    queryFn: () =>
      api.get<{ items: StaffMember[]; invites: StaffInvite[] }>("/admin/team"),
  });
}

export function useTeamActions() {
  const queryClient = useQueryClient();
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: keys.admin.team });
  const invite = useMutation({
    mutationFn: (input: {
      email: string;
      staffRoleId?: string;
      role?: "Admin" | "Support";
    }) => api.post<unknown>("/admin/team/invites", input),
    onSuccess: invalidate,
    meta: { successToast: "Invitation sent" },
  });
  const revokeInvite = useMutation({
    mutationFn: (id: string) =>
      api.delete<unknown>(`/admin/team/invites/${seg(id)}`),
    onSuccess: invalidate,
    meta: { successToast: "Invitation revoked" },
  });
  const changeRole = useMutation({
    mutationFn: (input: { id: string; staffRoleId: string }) =>
      api.patch<unknown>(`/admin/team/${seg(input.id)}`, {
        staffRoleId: input.staffRoleId,
      }),
    onSuccess: invalidate,
    meta: { successToast: "Role changed" },
  });
  const deactivate = useMutation({
    mutationFn: (input: { id: string; reason: string }) =>
      api.post<unknown>(`/admin/team/${seg(input.id)}/deactivate`, {
        reason: input.reason,
      }),
    onSuccess: invalidate,
    meta: { successToast: "Staff member deactivated" },
  });
  const restore = useMutation({
    mutationFn: (input: { id: string; reason: string }) =>
      api.post<unknown>(`/admin/users/${seg(input.id)}/reactivate`, {
        reason: input.reason,
      }),
    onSuccess: invalidate,
    meta: { successToast: "Access restored" },
  });
  return { invite, revokeInvite, changeRole, deactivate, restore };
}

export function useStaffRoles() {
  return useQuery({
    queryKey: keys.admin.roles,
    queryFn: () => api.get<{ items: StaffRoleRow[] }>("/admin/roles"),
  });
}

export function useStaffRoleActions() {
  const queryClient = useQueryClient();
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: keys.admin.roles });
    void queryClient.invalidateQueries({ queryKey: keys.admin.team });
  };
  const create = useMutation({
    mutationFn: (input: {
      name: string;
      description?: string;
      sections: AdminSection[];
    }) => api.post<StaffRoleRow>("/admin/roles", input),
    onSuccess: invalidate,
    meta: { successToast: "Role created" },
  });
  const update = useMutation({
    mutationFn: (input: {
      id: string;
      name?: string;
      sections?: AdminSection[];
    }) => {
      const { id, ...body } = input;
      return api.put<StaffRoleRow>(`/admin/roles/${seg(id)}`, body);
    },
    onSuccess: invalidate,
    meta: { successToast: "Role permissions saved" },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete<unknown>(`/admin/roles/${seg(id)}`),
    onSuccess: invalidate,
    meta: { successToast: "Role deleted" },
  });
  return { create, update, remove };
}

// ─── Two-factor policy and resets ────────────────────────────────────────────

export function useSecurityPolicy() {
  return useQuery({
    queryKey: ["admin", "security-policy"],
    queryFn: () => api.get<SecurityPolicy>("/admin/security-policy"),
  });
}

/** Requires re-authentication; call through `useReauth().run`. */
export function useSetSecurityPolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { superAdminMfaRequired: boolean }) =>
      api.put<SecurityPolicy>("/admin/security-policy", input),
    onSuccess: (data) =>
      queryClient.setQueryData(["admin", "security-policy"], data),
    meta: { successToast: "Policy updated" },
  });
}

/** Reset 2FA for a staff member (`scope` "team") or a member ("users"). Requires re-authentication. */
export function useResetMfa(scope: "team" | "users") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; reason: string }) =>
      api.post<{ reset: true; resetLinkSent: boolean }>(
        `/admin/${scope}/${seg(input.id)}/mfa-reset`,
        { reason: input.reason },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
    meta: { successToast: "Two-factor reset" },
  });
}
