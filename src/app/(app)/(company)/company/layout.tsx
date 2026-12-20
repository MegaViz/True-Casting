"use client";

/**
 * Company portal shell and guard: signed-in company accounts only (staff go
 * to the admin panel, talent to the app). Unfinished onboarding redirects to
 * /company/onboarding. The API enforces the same rules on every request.
 */
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { CompanySearch } from "@/app/(app)/(company)/company/components/company-search";
import { CreditBalanceCard } from "@/app/(app)/(company)/company/components/credit-balance-card";

const CreateCampaignDrawer = dynamic(
  () =>
    import(
      "@/app/(app)/(company)/company/components/create-campaign-drawer"
    ).then((mod) => mod.CreateCampaignDrawer),
  { ssr: false },
);
const CampaignDetailDrawer = dynamic(
  () =>
    import(
      "@/app/(app)/(company)/company/components/campaign-detail-drawer"
    ).then((mod) => mod.CampaignDetailDrawer),
  { ssr: false },
);

import {
  MaintenanceBanner,
  SuspendedScreen,
} from "@/components/common/account-screens";
import { ApprovalNotice } from "@/components/common/approval-notice";
import { SignOutConfirmDialog } from "@/components/common/sign-out-confirm-dialog";
import { MainLayout } from "@/components/layout/main-layout";
import type { ShellConfig } from "@/components/layout/shell-config";
import { Button } from "@/components/ui/button";
import {
  Briefcase,
  LayoutDashboard,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Users,
  Wallet,
} from "@/components/ui/icons";
import { WorkspaceLoader } from "@/components/ui/workspace-loader";
import {
  canBrowseCompanyRoute,
  companyNeedsOnboarding,
  homeFor,
  MEMBER_SIGN_IN,
} from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { writeNavHint } from "@/lib/bff-api-client";
import { mediaSrc } from "@/lib/media";
import { RealtimeProvider } from "@/providers/realtime-provider";
import { useMe } from "@/services/account";
import { useThreads } from "@/services/chat";
import { useCompany } from "@/services/company";
import { useSupportThreads } from "@/services/support";
import { useShortlists } from "@/services/talent";

function CompanyShell({
  children,
  owner,
}: {
  children: ReactNode;
  owner: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut } = useAuth();
  const [creatingCampaign, setCreatingCampaign] = useState(false);
  const [hasOpenedCreate, setHasOpenedCreate] = useState(false);
  const [createdListingId, setCreatedListingId] = useState<string | null>(null);
  const [hasOpenedDetail, setHasOpenedDetail] = useState(false);
  const me = useMe();
  const company = useCompany();
  const name = company.data?.companyName;
  const verified = company.data?.verified;
  const avatarUrl = mediaSrc(company.data?.logo, "w320");
  const userFullName = [me.data?.user.firstName, me.data?.user.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  const profileName =
    userFullName ||
    (owner
      ? company.data?.representativeName || company.data?.companyName
      : company.data?.companyName);
  const threads = useThreads();
  const support = useSupportThreads();
  const unreadChats =
    threads.items.reduce((sum, t) => sum + t.unread, 0) +
    (support.items.find((t) => t.isTeam)?.unread ?? 0);
  const supportUnread = support.items.reduce(
    (sum, t) => sum + (t.isTeam ? 0 : t.unread),
    0,
  );
  const shortlists = useShortlists();
  const shortlisted = (shortlists.data?.items ?? []).reduce(
    (sum, list) => sum + list.itemsCount,
    0,
  );
  const onboarding = pathname.startsWith("/company/onboarding");

  const config = useMemo<ShellConfig>(
    () => ({
      surfaceLabel: "Company workspace",
      brandTitle: name ?? undefined,
      brandSubtitle: name
        ? `${owner ? "Company admin" : "Member"}${verified ? " · Verified" : ""}`
        : undefined,
      settingsHref: "/company/settings/account",
      supportHref: "/company/support",
      supportBadge: supportUnread,
      profileName,
      profileVerified: verified,
      avatarUrl,
      groups: [
        {
          items: [
            {
              name: "Overview",
              href: "/company",
              icon: LayoutDashboard,
              exact: true,
            },
            { name: "Campaigns", href: "/company/listings", icon: Briefcase },
            { name: "Find talent", href: "/company/talent", icon: Search },
            {
              name: "Shortlists",
              href: "/company/shortlists",
              icon: Users,
              badge: shortlisted,
            },
            {
              name: "Messages",
              href: "/company/chat",
              icon: MessageSquare,
              badge: unreadChats,
            },
          ],
        },
        {
          label: "Account",
          items: [
            ...(owner
              ? [
                  {
                    name: "Wallet & plans",
                    href: "/company/wallet",
                    icon: Wallet,
                  },
                ]
              : []),
            {
              name: "Account",
              href: "/company/settings/account",
              icon: Settings,
            },
          ],
        },
      ],
      headerBadge: !onboarding ? (
        <ApprovalNotice kind="company" variant="badge" />
      ) : undefined,
      headerExtras: (
        <>
          <CompanySearch />
          <Button
            type="button"
            size="sm"
            className="min-h-11 min-w-11 shrink-0 sm:min-h-9 sm:min-w-9"
            onClick={() => setCreatingCampaign(true)}
            aria-label="Create campaign"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden sm:inline">Create campaign</span>
          </Button>
        </>
      ),
      notificationArea: "company",
      sidebarFooter: owner ? <CreditBalanceCard /> : undefined,
      banner: <MaintenanceBanner />,
      onSignOut: () =>
        signOut().finally(() => router.replace(MEMBER_SIGN_IN as Route)),
    }),
    [
      unreadChats,
      supportUnread,
      shortlisted,
      onboarding,
      signOut,
      router,
      name,
      profileName,
      avatarUrl,
      verified,
      owner,
    ],
  );

  useEffect(() => {
    if (creatingCampaign) setHasOpenedCreate(true);
  }, [creatingCampaign]);

  useEffect(() => {
    if (createdListingId) setHasOpenedDetail(true);
  }, [createdListingId]);

  return (
    <>
      <MainLayout config={config}>
        {owner && me.data?.user && me.data.user.onboardingStep !== "DONE" && (
          <div className="mb-4 rounded-lg border border-border bg-card p-3 text-sm">
            Your workspace is limited until your business is verified.{" "}
            <Link
              href="/company/onboarding"
              className="font-semibold text-brand underline"
            >
              {me.data.user.onboardingStep === "VERIFICATION"
                ? "Finish verification"
                : "Finish setup"}
            </Link>
          </div>
        )}
        {children}
      </MainLayout>
      {(creatingCampaign || hasOpenedCreate) && (
        <CreateCampaignDrawer
          open={creatingCampaign}
          onOpenChange={setCreatingCampaign}
          onCreated={(listing) => setCreatedListingId(listing.id)}
        />
      )}
      {(Boolean(createdListingId) || hasOpenedDetail) && (
        <CampaignDetailDrawer
          listingId={createdListingId}
          open={Boolean(createdListingId)}
          onOpenChange={(open) => {
            if (!open) setCreatedListingId(null);
          }}
        />
      )}
    </>
  );
}

export default function CompanyLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user: sessionUser, navHint, loading, signOut } = useAuth();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const isCompanyAccount =
    sessionUser?.accountType === "COMPANY" && sessionUser.role === "member";
  // /me is fresher than the session payload (onboarding step, status).
  const me = useMe(isCompanyAccount);
  const user = me.data?.user ?? sessionUser;
  const owner = me.data
    ? me.data.companyRole !== "MEMBER"
    : navHint?.companyRole !== "MEMBER";
  const locked = me.data?.companySeatLocked ?? navHint?.companySeatLocked;

  useEffect(() => {
    if (!me.data?.user) return;
    writeNavHint("member", me.data.user, {
      companyRole: me.data.companyRole ?? undefined,
      companySeatLocked: me.data.companySeatLocked,
    });
  }, [me.data]);

  const destination = useMemo(() => {
    if (loading) return null;
    if (!user) return `${MEMBER_SIGN_IN}?next=${encodeURIComponent(pathname)}`;
    if (user.accountType !== "COMPANY" || user.role !== "member")
      return homeFor(user);
    if (
      !owner &&
      !locked &&
      ["/company/wallet", "/company/onboarding"].some((prefix) =>
        pathname.startsWith(prefix),
      )
    )
      return "/company";
    if (
      companyNeedsOnboarding(user) &&
      !canBrowseCompanyRoute(user.onboardingStep, pathname) &&
      !pathname.startsWith("/company/onboarding")
    ) {
      if (me.isLoading) return null;
      return "/company/onboarding";
    }
    return null;
  }, [loading, user, me.isLoading, pathname, owner, locked]);

  useEffect(() => {
    if (destination) router.replace(destination as Route);
  }, [destination, router]);

  // Onboarding and the settings view bring their own full-page layout.
  const ownLayout = ["/company/onboarding", "/company/settings"].some(
    (prefix) => pathname.startsWith(prefix),
  );
  const hintedAccess = Boolean(
    loading &&
      !user &&
      navHint &&
      navHint.accountType === "COMPANY" &&
      navHint.role === "member" &&
      navHint.status === "ACTIVE" &&
      !navHint.companySeatLocked &&
      (ownLayout ||
        !companyNeedsOnboarding({ onboardingStep: navHint.onboardingStep }) ||
        canBrowseCompanyRoute(navHint.onboardingStep, pathname)),
  );
  const awaitingOnboardingCheck = Boolean(
    isCompanyAccount &&
      user &&
      companyNeedsOnboarding(user) &&
      !ownLayout &&
      !canBrowseCompanyRoute(user.onboardingStep, pathname) &&
      me.isLoading,
  );

  if (
    !hintedAccess &&
    (loading || !user || destination || awaitingOnboardingCheck)
  )
    return <WorkspaceLoader surface="company" />;
  if (user && (user.status === "SUSPENDED" || user.status === "BLOCKED")) {
    return (
      <SuspendedScreen
        user={user}
        onSignOut={() =>
          signOut().finally(() => router.replace(MEMBER_SIGN_IN as Route))
        }
      />
    );
  }

  if (locked) {
    const support =
      pathname === "/company/support" ||
      pathname.startsWith("/company/support/");
    return (
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-12">
        {support ? (
          children
        ) : (
          <>
            <h1 className="text-2xl font-semibold">
              Company workspace unavailable
            </h1>
            <p>Contact your company admin to restore your access.</p>
            <Link className="underline" href="/company/support">
              Get support
            </Link>
          </>
        )}
        <button
          type="button"
          className="text-sm underline"
          onClick={() => setConfirmSignOut(true)}
        >
          Sign out
        </button>
        <SignOutConfirmDialog
          open={confirmSignOut}
          onOpenChange={setConfirmSignOut}
          onConfirm={() => signOut()}
        />
      </main>
    );
  }

  return (
    <RealtimeProvider area="company">
      {ownLayout ? (
        children
      ) : (
        <CompanyShell owner={me.data?.companyRole !== "MEMBER"}>
          {children}
        </CompanyShell>
      )}
    </RealtimeProvider>
  );
}
