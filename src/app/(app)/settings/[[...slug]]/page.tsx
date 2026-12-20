"use client";

/**
 * /settings/<section> for every role: forwards to the signed-in account's own
 * settings area (talent /home, company /company, staff /admin), whose layout
 * then guards it. Unknown sections 404 there.
 */
import type { Route } from "next";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { WorkspaceLoader } from "@/components/ui/workspace-loader";
import { MEMBER_SIGN_IN, homeFor, isStaffMember } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";

export default function SettingsRedirect() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { slug } = useParams<{ slug?: string[] }>();
  const rest = slug?.length ? `/${slug.join("/")}` : "";

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(
        `${MEMBER_SIGN_IN}?next=${encodeURIComponent(`/settings${rest}`)}` as Route,
      );
      return;
    }
    const base = isStaffMember(user)
      ? "/admin"
      : user.accountType === "COMPANY"
        ? "/company"
        : "/home";
    // homeFor keeps the target when allowed and sends unfinished onboarding there first.
    router.replace(homeFor(user, `${base}/settings${rest}`) as Route);
  }, [loading, user, rest, router]);

  return <WorkspaceLoader />;
}
