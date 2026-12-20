"use client";

/**
 * Admin panel shell and guard (served on the admin host): staff only, MFA
 * enrolled, navigation filtered by GET /admin/me/permissions, 30-minute idle
 * sign-out. Moderators (Support) see moderation sections only; the API
 * enforces the same rules on every request.
 */
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useMemo } from "react";
import { AdminPermissionsProvider } from "@/app/(app)/(admin)/admin/components/admin-context";
import {
  EnvironmentBadge,
  GlobalSearch,
} from "@/app/(app)/(admin)/admin/components/admin-header-tools";
import { useIdleTimeout } from "@/app/(app)/(admin)/admin/hooks/use-idle-timeout";
import { allowed } from "@/app/(app)/(admin)/admin/utils/permissions";
import {
  MaintenanceBanner,
  SessionErrorScreen,
} from "@/components/common/account-screens";
import { MainLayout } from "@/components/layout/main-layout";
import type {
  ShellConfig,
  ShellNavItem,
} from "@/components/layout/shell-config";
import {
  BadgeCheck,
  BarChart3,
  Briefcase,
  CreditCard,
  Flag,
  HelpCircle,
  LayoutDashboard,
  ScrollText,
  Server,
  Settings2,
  Users,
} from "@/components/ui/icons";
import { WorkspaceLoader } from "@/components/ui/workspace-loader";
import { hasCode } from "@/lib/api/errors";
import type { Permission } from "@/lib/api/types";
import { isStaffMember, MFA_SETUP, STAFF_SIGN_IN } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { RealtimeProvider } from "@/providers/realtime-provider";
import { useAdminDashboard, useStaffPermissions } from "@/services/admin";
import { useSupportInbox } from "@/services/support";

const IDLE_MS = 30 * 60 * 1000;

type NavEntry = ShellNavItem & {
  permission?: Permission;
  group?: "Platform" | "Account";
};

/** Sidebar of the Figma admin, plus listing approvals and the Super Admin platform group. */
const NAV: NavEntry[] = [
  {
    name: "Dashboard",
    href: "/admin",
    icon: LayoutDashboard,
    exact: true,
    permission: "dashboard.read",
  },
  {
    name: "Verifications",
    href: "/admin/verifications",
    icon: BadgeCheck,
    permission: "verifications.review",
  },
  {
    name: "Listings",
    href: "/admin/listings",
    icon: Briefcase,
    permission: "listings.moderate",
  },
  {
    name: "Reports & Flags",
    href: "/admin/reports",
    icon: Flag,
    permission: "reports.resolve",
  },
  {
    name: "Support inbox",
    href: "/admin/support",
    icon: HelpCircle,
    permission: "support.manage",
  },
  {
    name: "Users",
    href: "/admin/users",
    icon: Users,
    permission: "users.read",
  },
  {
    name: "Payments",
    href: "/admin/payments",
    icon: CreditCard,
    permission: "payments.manage",
  },
  {
    name: "Analytics",
    href: "/admin/analytics",
    icon: BarChart3,
    permission: "analytics.read",
  },
  {
    group: "Platform",
    name: "System health",
    href: "/admin/system",
    icon: Server,
    permission: "audit.read",
  },
  {
    group: "Platform",
    name: "Audit & events",
    href: "/admin/audit",
    icon: ScrollText,
    permission: "audit.read",
  },
  {
    group: "Account",
    name: "Settings",
    href: "/admin/settings/profile",
    icon: Settings2,
  },
];

/** Pages under the (settings) route group: settings plus the platform config pages. */
const SETTINGS_PATH =
  /^(\/admin)?\/(settings|team|pricing|app-config|banners|catalog|offensive-terms)(\/|$)/;

function AdminShell({
  permissions,
  children,
}: {
  permissions: Permission[];
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { signOut } = useAuth();
  const dashboard = useAdminDashboard();
  const d = dashboard.data;
  const supportAllowed = permissions.includes("support.manage");
  const inbox = useSupportInbox({ status: "OPEN" }, supportAllowed);
  const supportUnread = inbox.firstPage?.unreadThreads;

  const badges = useMemo<Record<string, number | undefined>>(
    () =>
      d
        ? {
            "/admin/verifications":
              d.pendingVerifications.companies +
              d.pendingVerifications.kyc +
              d.pendingVerifications.minors,
            "/admin/listings": d.listingsUnderReview,
            "/admin/reports": Object.values(d.openReportsByPriority).reduce(
              (a, b) => a + b,
              0,
            ),
            "/admin/support": supportUnread,
          }
        : { "/admin/support": supportUnread },
    [d, supportUnread],
  );

  const leave = useCallback(
    (reason?: string) =>
      signOut().finally(() =>
        router.replace(
          `${STAFF_SIGN_IN}${reason ? `?reason=${reason}` : ""}` as Route,
        ),
      ),
    [signOut, router],
  );
  useIdleTimeout(IDLE_MS, () => leave("idle"));

  const config = useMemo<ShellConfig>(() => {
    const visible = allowed(NAV, permissions);
    const groups = [
      { label: "Operations", group: undefined },
      { label: "Platform", group: "Platform" },
      { label: "Account", group: "Account" },
    ]
      .map(({ label, group }) => ({
        label,
        items: visible
          .filter((item) => item.group === group)
          .map(({ permission: _p, group: _g, ...item }) => ({
            ...item,
            badge: badges[item.href],
          })),
      }))
      .filter((section) => section.items.length > 0);
    return {
      surfaceLabel: "Admin panel",
      settingsHref: "/admin/settings/profile",
      groups,
      headerExtras: (
        <>
          <GlobalSearch />
          <EnvironmentBadge />
        </>
      ),
      notificationArea: "admin",
      banner: <MaintenanceBanner />,
      onSignOut: () => leave(),
    };
  }, [permissions, leave, badges]);

  // The settings view brings its own layout; the idle sign-out above still applies.
  if (SETTINGS_PATH.test(pathname)) return children;
  return <MainLayout config={config}>{children}</MainLayout>;
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const staff = Boolean(user && isStaffMember(user));
  const permissions = useStaffPermissions(staff);
  // The API decides whether MFA enrolment is required (STAFF_MFA_REQUIRED).
  const mfaRequired = hasCode(permissions.error, "MFA_REQUIRED");

  const destination = useMemo(() => {
    if (loading) return null;
    if (!user) return `${STAFF_SIGN_IN}?next=${encodeURIComponent(pathname)}`;
    // A talent/company session in the same browser must not bounce the visitor
    // to the landing page: show the staff sign-in instead.
    if (!isStaffMember(user)) return STAFF_SIGN_IN;
    if (mfaRequired) return MFA_SETUP;
    return null;
  }, [loading, user, pathname, mfaRequired]);

  useEffect(() => {
    if (destination) router.replace(destination as Route);
  }, [destination, router]);

  if (loading || destination || permissions.isLoading)
    return <WorkspaceLoader surface="admin" />;
  if (!permissions.data)
    return <SessionErrorScreen onRetry={() => permissions.refetch()} />;

  return (
    <AdminPermissionsProvider value={permissions.data}>
      <RealtimeProvider area="admin">
        <AdminShell permissions={permissions.data.permissions}>
          {children}
        </AdminShell>
      </RealtimeProvider>
    </AdminPermissionsProvider>
  );
}
