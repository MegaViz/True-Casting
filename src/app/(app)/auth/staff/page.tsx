"use client";

/**
 * Staff sign-in for the admin panel: email + password, then the second
 * factor for the account's method (authenticator app, or an emailed code for
 * non-Super-Admin staff) or a recovery code. Staff without 2FA continue to
 * enrolment. "Forgot password" returns here after the reset.
 */
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useState } from "react";
import { AuthLayout } from "@/app/(app)/auth/components/auth-layout";
import { MfaChallenge as MfaChallengeStep } from "@/app/(app)/auth/components/mfa-challenge";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/api/errors";
import type { MfaChallenge } from "@/lib/api/types";
import { homeFor, isStaffMember } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { emailFieldError } from "@/lib/utils";
import { isMfaChallenge } from "@/services/auth";

function StaffSignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const id = useId();
  const { user, loading, signInWithPassword, signOut, endReason } = useAuth();
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const emailError = emailFieldError(email, {
    required: emailTouched,
    label: "work email",
  });
  const passwordError =
    passwordTouched && !password ? "Enter your password." : undefined;

  useEffect(() => {
    if (loading || !user) return;
    if (isStaffMember(user)) router.replace(homeFor(user, next) as Route);
  }, [loading, user, next, router]);

  const submitPassword = async () => {
    setError(null);
    setEmailTouched(true);
    setPasswordTouched(true);
    if (
      emailFieldError(email, { required: true, label: "work email" }) ||
      !password
    ) {
      setError("Enter a valid work email and password.");
      return;
    }
    setBusy(true);
    try {
      const result = await signInWithPassword(email.trim(), password);
      if (isMfaChallenge(result)) {
        setChallenge(result);
        setPassword("");
      } else if (!isStaffMember(result.user)) {
        await signOut();
        setError("This account is not a staff account.");
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout showHomeLink={false} showcaseVariant="staff">
      <div className="mx-auto w-full max-w-sm space-y-6">
        <AuthHeader
          eyebrow="Admin panel"
          title={challenge ? "Two-factor verification" : "Staff sign-in"}
          subtitle={
            challenge
              ? "Confirm it is you to continue."
              : "For Super Admins and Trust & Safety moderators."
          }
        />
        {(endReason === "STAFF_IDLE_TIMEOUT" ||
          params.get("reason") === "idle") &&
          !challenge && (
            <p
              role="status"
              className="rounded-md border border-border bg-muted px-3 py-2 text-sm"
            >
              You were signed out after 30 minutes of inactivity.
            </p>
          )}

        {!challenge ? (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              submitPassword();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-email`} required>
                Work email
              </Label>
              <Input
                id={`${id}-email`}
                type="email"
                autoComplete="username"
                placeholder="name@company.com"
                value={email}
                error={emailError}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setError(null);
                }}
                onBlur={() => setEmailTouched(true)}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor={`${id}-password`} required>
                  Password
                </Label>
                <Link
                  href="/auth/forgot-password"
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                id={`${id}-password`}
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                error={passwordError}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError(null);
                }}
                onBlur={() => setPasswordTouched(true)}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" loading={busy}>
              Continue <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </form>
        ) : (
          <MfaChallengeStep
            challenge={challenge}
            onCancel={() => setChallenge(null)}
            onVerified={async (member) => {
              if (!isStaffMember(member)) {
                await signOut();
                setChallenge(null);
                setError("This account is not a staff account.");
              }
            }}
          />
        )}
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Admin accounts are created by Super Admin only.
        </p>
      </div>
    </AuthLayout>
  );
}

export default function StaffSignInPage() {
  return (
    <Suspense>
      <StaffSignIn />
    </Suspense>
  );
}
