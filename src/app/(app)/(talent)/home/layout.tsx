"use client";

/**
 * Member area shell and guard for talent accounts (the same accounts and
 * features as the mobile app). Companies go to their portal, staff to the
 * admin panel. Unfinished profile setup redirects to /home/onboarding.
 */
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo } from "react";
import { TalentHeaderSearch } from "@/app/(app)/(talent)/home/components/talent-header-search";
import {
  MaintenanceBanner,
  SuspendedScreen,
} from "@/components/common/account-screens";
import { ApprovalNotice } from "@/components/common/approval-notice";
import { MainLayout } from "@/components/layout/main-layout";
import type { ShellConfig } from "@/components/layout/shell-config";
import {
  FileText,
  LayoutDashboard,
  MessageSquare,
  Search,
  User,
} from "@/components/ui/icons";
import { WorkspaceLoader } from "@/components/ui/workspace-loader";
import {
  canBrowseTalentRoute,
  homeFor,
  MEMBER_SIGN_IN,
  talentNeedsOnboarding,
} from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { mediaSrc } from "@/lib/media";
import { RealtimeProvider } from "@/providers/realtime-provider";
import { useMe } from "@/services/account";
import { useThreads } from "@/services/chat";
import { useSupportThreads } from "@/services/support";
import { useTalentMe } from "@/services/talent-me";

function MemberShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const onboarding = usePathname().startsWith("/home/onboarding");
  const { signOut } = useAuth();
  const talent = useTalentMe();
  const threads = useThreads();
  const support = useSupportThreads();
  const unreadChats =
    threads.items.reduce((sum, t) => sum + t.unread, 0) +
    (support.items.find((t) => t.isTeam)?.unread ?? 0);
  const supportUnread = support.items.reduce(
    (sum, t) => sum + (t.isTeam ? 0 : t.unread),
    0,
  );
  const avatarUrl = mediaSrc(talent.data?.profilePhoto, "w320");

  const config = useMemo<ShellConfig>(
    () => ({
      surfaceLabel: "Talent workspace",
      settingsHref: "/home/profile?tab=account",
      settingsLabel: "My Profile",
      supportHref: "/home/support",
      supportBadge: supportUnread,
      profileName: talent.data?.displayName,
      profileVerified: talent.data?.kycStatus === "APPROVED",
      avatarUrl,
      groups: [
        {
          items: [
            {
              name: "Home",
              href: "/home",
              icon: LayoutDashboard,
              exact: true,
            },
            {
              name: "Opportunities",
              href: "/home/opportunities",
              icon: Search,
            },
            {
              name: "Applications",
              href: "/home/applications",
              icon: FileText,
            },
            {
              name: "Messages",
              href: "/home/chat",
              icon: MessageSquare,
              badge: unreadChats,
            },
            { name: "My Profile", href: "/home/profile", icon: User },
          ],
        },
      ],
      headerBadge: !onboarding ? (
        <ApprovalNotice kind="talent" variant="badge" />
      ) : undefined,
      headerExtras: <TalentHeaderSearch />,
      notificationArea: "member",
      banner: <MaintenanceBanner />,
      onSignOut: () =>
        signOut().finally(() => router.replace(MEMBER_SIGN_IN as Route)),
    }),
    [
      talent.data?.displayName,
      talent.data?.kycStatus,
      avatarUrl,
      unreadChats,
      supportUnread,
      onboarding,
      signOut,
      router,
    ],
  );

  return (
    <MainLayout config={config}>
      {talent.data && talent.data.onboarding.step !== "DONE" && (
        <div className="mb-4 rounded-lg border border-border bg-card p-3 text-sm">
          Browse opportunities now. Applying requires approved identity
          verification.{" "}
          <Link
            href="/home/onboarding"
            className="font-semibold text-brand underline"
          >
            Finish setup
          </Link>
        </div>
      )}
      {children}
    </MainLayout>
  );
}

export default function MemberLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user: sessionUser, navHint, loading, signOut } = useAuth();
  const isTalent =
    sessionUser?.accountType === "TALENT" && sessionUser.role === "member";
  // /me is fresher than the session payload (onboarding step, status).
  const me = useMe(isTalent);
  const user = me.data?.user ?? sessionUser;
  // The profile's live step wins over the stored one, which only refreshes on
  // the next profile write (a submitted ID already counts as finished).
  const talent = useTalentMe(isTalent);

  const destination = useMemo(() => {
    if (loading) return null;
    if (!user) return `${MEMBER_SIGN_IN}?next=${encodeURIComponent(pathname)}`;
    if (user.accountType !== "TALENT" || user.role !== "member")
      return homeFor(user);
    const onboarding = pathname.startsWith("/home/onboarding");
    const onboardingStep = talent.data?.onboarding.step ?? user.onboardingStep;
    const needsOnboarding = talentNeedsOnboarding({ onboardingStep });
    if (!onboarding && !canBrowseTalentRoute(onboardingStep, pathname)) {
      if (me.isLoading || talent.isLoading) return null;
      return "/home/onboarding";
    }
    if (!needsOnboarding && onboarding) {
      if (!me.data && talent.isLoading) return null;
      return "/home";
    }
    return null;
  }, [
    loading,
    user,
    me.data,
    me.isLoading,
    talent.isLoading,
    talent.data,
    pathname,
  ]);

  useEffect(() => {
    if (destination) router.replace(destination as Route);
  }, [destination, router]);

  const ownLayout = pathname.startsWith("/home/onboarding");
  const hintedAccess = Boolean(
    loading &&
      !user &&
      navHint &&
      navHint.accountType === "TALENT" &&
      navHint.role === "member" &&
      navHint.status === "ACTIVE" &&
      (ownLayout || canBrowseTalentRoute(navHint.onboardingStep, pathname)),
  );
  const effectiveStep = talent.data?.onboarding.step ?? user?.onboardingStep;
  const awaitingStepConfirmation = Boolean(
    isTalent &&
      !ownLayout &&
      effectiveStep &&
      !canBrowseTalentRoute(effectiveStep, pathname) &&
      (me.isLoading || talent.isLoading),
  );

  if (
    !hintedAccess &&
    (loading || !user || destination || awaitingStepConfirmation)
  )
    return <WorkspaceLoader surface="talent" />;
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

  return (
    <RealtimeProvider area="member">
      {ownLayout ? children : <MemberShell>{children}</MemberShell>}
    </RealtimeProvider>
  );
}
