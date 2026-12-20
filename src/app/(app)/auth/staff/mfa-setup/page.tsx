"use client";

/**
 * Two-factor enrolment for staff (required before the admin panel opens):
 * authenticator app or, for staff who are not Super Admins, an emailed code;
 * then the ten recovery codes, shown exactly once. Super Admins may only use
 * the authenticator app.
 */
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthLayout } from "@/app/(app)/auth/components/auth-layout";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { TwoFactorSetup } from "@/components/common/auth/two-factor-setup";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/api/errors";
import type { MfaMethod, SecurityOverview } from "@/lib/api/types";
import { ADMIN_HOME, isStaffMember, STAFF_SIGN_IN } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { authRequests } from "@/services/auth";

const LABEL: Record<MfaMethod, string> = {
  TOTP: "Authenticator app",
  EMAIL: "Email code",
};
const DETAIL: Record<MfaMethod, string> = {
  TOTP: "Google Authenticator, Microsoft Authenticator, 1Password, Authy… The safer choice.",
  EMAIL:
    "A 6-digit code is emailed to you at every sign-in. Only as strong as your mailbox.",
};

export default function MfaSetupPage() {
  const router = useRouter();
  const { user, loading, reloadUser, signOut } = useAuth();
  const [info, setInfo] = useState<SecurityOverview | null>(null);
  const [method, setMethod] = useState<MfaMethod | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user || !isStaffMember(user)) {
      router.replace(STAFF_SIGN_IN as Route);
      return;
    }
    authRequests
      .security()
      .then((data) => {
        setInfo(data);
        // Already enrolled with a method that satisfies the policy: nothing to do here.
        if (!data.enrolmentRequired && data.method && !method)
          router.replace(ADMIN_HOME as Route);
        else if (data.allowedMethods.length === 1)
          setMethod((current) => current ?? data.allowedMethods[0] ?? null);
      })
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [loading, user, router, method]);

  const finish = async () => {
    setFinishing(true);
    try {
      // The session snapshot now carries the method; refresh to pick it up.
      await reloadUser().catch(() => null);
      router.replace(ADMIN_HOME as Route);
    } finally {
      setFinishing(false);
    }
  };

  return (
    <AuthLayout showHomeLink={false}>
      <div className="mx-auto w-full max-w-md space-y-6">
        <AuthHeader
          eyebrow="Admin panel"
          title="Set up two-factor authentication"
          subtitle={
            info?.allowedMethods.length === 1
              ? "Super Admin accounts need an authenticator app (Google Authenticator, 1Password, Authy…)."
              : "Staff accounts need a second step at sign-in. Choose how you will get your code."
          }
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!info && !error && <Skeleton className="h-40 w-full" rounded="lg" />}
        {info && !method && (
          <ul className="space-y-3">
            {info.allowedMethods.map((value) => (
              <li key={value}>
                <button
                  type="button"
                  className="w-full rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-brand"
                  onClick={() => setMethod(value)}
                >
                  <span className="block text-sm font-semibold">
                    {LABEL[value]}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {DETAIL[value]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {info && method && (
          <TwoFactorSetup
            method={method}
            onDone={finish}
            doneLabel={
              finishing
                ? "Opening the admin panel…"
                : "Continue to the admin panel"
            }
            onCancel={
              info.allowedMethods.length > 1 ? () => setMethod(null) : undefined
            }
          />
        )}
        <Button
          variant="ghost"
          className="w-full text-xs text-muted-foreground"
          onClick={async () => {
            await signOut();
            router.replace(STAFF_SIGN_IN as Route);
          }}
        >
          Sign in with a different account
        </Button>
      </div>
    </AuthLayout>
  );
}
