"use client";

/**
 * Sign-in for talent and companies (the same accounts as the mobile app).
 * Phone + one-time code is the product login; email and password remains
 * available for accounts created that way (and is the only option while phone
 * login is switched off in production). An unregistered number is sent to
 * Create account, as in the mobile app.
 */
import type { CountryCode } from "libphonenumber-js";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useState } from "react";
import { AuthLayout } from "@/app/(app)/auth/components/auth-layout";
import { MfaChallenge as MfaChallengeStep } from "@/app/(app)/auth/components/mfa-challenge";
import { PhoneInput } from "@/app/(app)/auth/components/phone-input";
import { validatePhone } from "@/app/(app)/auth/utils/phone";
import { DEV_OTP_CODE, normalizePhone } from "@/app/(app)/auth/utils/phone-otp";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { GoogleButton } from "@/components/common/auth/google-button";
import { OtpInput } from "@/components/common/auth/otp-input";
import { Button } from "@/components/ui/button";
import { ArrowRight, Mail, Smartphone } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TabBar } from "@/components/ui/tab-bar";
import { errorMessage, hasCode } from "@/lib/api/errors";
import type { MfaChallenge } from "@/lib/api/types";
import { homeFor, isStaffMember } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { getDeviceId } from "@/lib/bff-api-client";
import { isValidEmail } from "@/lib/utils";
import { authRequests, isMfaChallenge } from "@/services/auth";
import { useAppConfig } from "@/services/catalog";

function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const {
    user,
    loading,
    applySession,
    signInWithPassword,
    endReason,
    signOut,
  } = useAuth();
  // Set when a first factor (password, phone or Google) needs the second step.
  const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
  const appConfig = useAppConfig();
  const phoneLogin = appConfig.data?.featureFlags.phoneLogin !== false;
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const id = useId();

  useEffect(() => {
    if (appConfig.data && !appConfig.data.featureFlags.phoneLogin)
      setMode("email");
  }, [appConfig.data]);

  useEffect(() => {
    // Staff sessions never auto-forward from the member sign-in: the admin
    // panel has its own entry (/auth/staff), so this form stays usable.
    if (!loading && user && !isStaffMember(user))
      router.replace(homeFor(user, next) as Route);
  }, [loading, user, next, router]);

  // ── phone flow ────────────────────────────────────────────────────────
  const [country, setCountry] = useState<CountryCode>("IN");
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [unregistered, setUnregistered] = useState(false);
  const [googleNew, setGoogleNew] = useState(false);

  const googleSignIn = async (idToken: string) => {
    setError(null);
    setUnregistered(false);
    setBusy(true);
    try {
      const result = await authRequests.google({
        idToken,
        deviceId: getDeviceId(),
      });
      if (isMfaChallenge(result)) {
        setChallenge(result);
        return;
      }
      const member = applySession(result);
      router.replace(homeFor(member, next) as Route);
    } catch (e) {
      if (hasCode(e, "CONSENT_REQUIRED", "NEW_MEMBER_ACCOUNT_TYPE_REQUIRED")) {
        setGoogleNew(true);
        setUnregistered(true);
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  };
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const requestCode = async () => {
    setError(null);
    setPhoneError(null);
    setUnregistered(false);
    const problem = validatePhone(phone, country);
    if (problem) {
      setPhoneError(problem);
      return;
    }
    setBusy(true);
    try {
      const result = await authRequests.requestOtp(
        normalizePhone(phone, country),
        getDeviceId(),
      );
      setStep("code");
      setResendIn(result.resendAfter);
      if (DEV_OTP_CODE) {
        setCode(DEV_OTP_CODE);
        await verifyCode(DEV_OTP_CODE);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (entered = code) => {
    setError(null);
    if (!/^\d{6}$/.test(entered)) {
      setError("Enter the 6-digit code.");
      return;
    }
    setBusy(true);
    try {
      const result = await authRequests.verifyOtp({
        phone: normalizePhone(phone, country),
        code: entered,
        deviceId: getDeviceId(),
      });
      if (isMfaChallenge(result)) {
        setChallenge(result);
        return;
      }
      const member = applySession(result);
      router.replace(homeFor(member, next) as Route);
    } catch (e) {
      if (hasCode(e, "CONSENT_REQUIRED", "NEW_MEMBER_ACCOUNT_TYPE_REQUIRED")) {
        setUnregistered(true);
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  };

  // ── email flow ────────────────────────────────────────────────────────
  const [identifier, setIdentifier] = useState("");
  const [identifierTouched, setIdentifierTouched] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordTouched, setPasswordTouched] = useState(false);

  const trimmedIdentifier = identifier.trim();
  const identifierError = (() => {
    if (!trimmedIdentifier) {
      return identifierTouched ? "Enter your email or username." : undefined;
    }
    if (/\s/.test(trimmedIdentifier)) {
      return "Email or username cannot contain spaces.";
    }
    if (trimmedIdentifier.includes("@") && !isValidEmail(trimmedIdentifier)) {
      return "Enter a valid email address (e.g. name@example.com).";
    }
    if (
      !trimmedIdentifier.includes("@") &&
      !/^[a-zA-Z0-9_.-]+$/.test(trimmedIdentifier)
    ) {
      return "Enter a valid email address or username.";
    }
    return undefined;
  })();

  const passwordFieldError =
    passwordTouched && !password ? "Enter your password." : undefined;

  const signInEmail = async () => {
    setError(null);
    setIdentifierTouched(true);
    setPasswordTouched(true);
    if (identifierError || !trimmedIdentifier || !password) {
      if (!trimmedIdentifier || !password) {
        setError("Enter your email and password.");
      }
      return;
    }
    setBusy(true);
    try {
      const result = await signInWithPassword(trimmedIdentifier, password);
      if (isMfaChallenge(result)) {
        setChallenge(result);
        return;
      }
      router.replace(homeFor(result.user, next) as Route);
    } catch (e) {
      setError(
        hasCode(e, "EMAIL_NOT_VERIFIED")
          ? "Verify your email first. Check your inbox for the link."
          : errorMessage(e),
      );
    } finally {
      setBusy(false);
    }
  };

  const ended =
    endReason === "STAFF_IDLE_TIMEOUT"
      ? "You were signed out after inactivity."
      : params.get("reason") === "session_expired"
        ? "Your session ended. Please sign in again."
        : null;

  if (challenge)
    return (
      <AuthLayout showHomeLink>
        <div className="mx-auto w-full max-w-sm space-y-6">
          <AuthHeader
            eyebrow="True Casting"
            title="Two-factor verification"
            subtitle="Confirm it is you to continue."
          />
          <MfaChallengeStep
            challenge={challenge}
            onCancel={() => setChallenge(null)}
            onVerified={async (member) => {
              // Staff have their own entry point; do not leave a staff session on this form.
              if (isStaffMember(member)) {
                await signOut();
                setChallenge(null);
                setError("Staff accounts sign in on the admin panel.");
                return;
              }
              router.replace(homeFor(member, next) as Route);
            }}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      </AuthLayout>
    );

  return (
    <AuthLayout showHomeLink>
      <div className="mx-auto w-full max-w-sm space-y-6">
        <AuthHeader
          eyebrow="True Casting"
          title="Welcome back"
          subtitle="Sign in with the same account you use in the mobile app."
        />
        {ended && (
          <p
            role="status"
            className="rounded-xl border border-border/80 bg-surface-raised px-3.5 py-2.5 text-sm"
          >
            {ended}
          </p>
        )}
        {phoneLogin && (
          <TabBar
            label="Sign-in method"
            fullWidth
            items={[
              {
                value: "phone",
                label: "Mobile number",
                icon: <Smartphone className="h-4 w-4" aria-hidden />,
              },
              {
                value: "email",
                label: "Email",
                icon: <Mail className="h-4 w-4" aria-hidden />,
              },
            ]}
            value={mode}
            onChange={(value) => {
              setError(null);
              setMode(value);
            }}
          />
        )}

        {mode === "phone" ? (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (step === "phone") requestCode();
              else verifyCode();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-phone`} required>
                Mobile number
              </Label>
              <PhoneInput
                id={`${id}-phone`}
                country={country}
                onCountryChange={(nextCountry) => {
                  setCountry(nextCountry);
                  setPhoneError(null);
                  setError(null);
                }}
                value={phone}
                onChange={(digits) => {
                  setPhone(digits);
                  setError(null);
                  if (digits.length === 0) {
                    setPhoneError(null);
                  } else if (
                    (country === "IN" && digits.length >= 10) ||
                    (country !== "IN" && digits.length >= 7)
                  ) {
                    setPhoneError(validatePhone(digits, country));
                  } else {
                    setPhoneError(null);
                  }
                }}
                onBlur={() => {
                  if (phone.length > 0) {
                    setPhoneError(validatePhone(phone, country));
                  }
                }}
                disabled={step === "code"}
                error={phoneError}
              />
            </div>
            {step === "code" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor={`${id}-code`} required>
                    6-digit code
                  </Label>
                  <OtpInput
                    value={code}
                    onChange={(nextCode) => {
                      setCode(nextCode);
                      setError(null);
                    }}
                    invalid={Boolean(error)}
                  />
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <button
                      type="button"
                      className="inline-flex items-center underline-offset-2 hover:underline max-sm:min-h-11"
                      onClick={() => {
                        setStep("phone");
                        setCode("");
                        setUnregistered(false);
                      }}
                    >
                      Change number
                    </button>
                    <button
                      type="button"
                      disabled={resendIn > 0 || busy}
                      className="inline-flex items-center underline-offset-2 hover:underline disabled:no-underline disabled:opacity-60 max-sm:min-h-11"
                      onClick={requestCode}
                    >
                      {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
                    </button>
                  </div>
                </div>
              </>
            )}
            {unregistered && (
              <p
                role="alert"
                className="rounded-xl border border-border/80 bg-surface-raised px-3.5 py-2.5 text-sm"
              >
                {googleNew
                  ? "This Google account has no True Casting account yet."
                  : "This number is not registered yet."}{" "}
                <Link
                  href="/auth/signup"
                  className="inline-flex min-h-11 items-center font-semibold text-foreground underline-offset-2 hover:underline sm:min-h-0"
                >
                  Create an account
                </Link>{" "}
                or{" "}
                <Link
                  href="/auth/signup?role=company"
                  className="inline-flex min-h-11 items-center font-semibold text-foreground underline-offset-2 hover:underline sm:min-h-0"
                >
                  sign up as a company
                </Link>
              </p>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              {step === "phone" ? "Send code" : "Verify and continue"}
            </Button>
            {step === "phone" && <GoogleButton onCredential={googleSignIn} />}
          </form>
        ) : (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              signInEmail();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-email`} required>
                Email or username
              </Label>
              <Input
                id={`${id}-email`}
                autoComplete="username"
                placeholder="you@example.com or username"
                value={identifier}
                error={identifierError}
                onChange={(event) => {
                  setIdentifier(event.target.value);
                  setError(null);
                }}
                onBlur={() => setIdentifierTouched(true)}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor={`${id}-password`} required>
                  Password
                </Label>
                <Link
                  href="/auth/forgot-password"
                  className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground max-sm:min-h-11"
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
                error={passwordFieldError}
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
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              Sign in <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </form>
        )}

        <div className="space-y-1.5 text-center text-sm text-muted-foreground">
          <p>
            New to True Casting?{" "}
            <Link
              href="/auth/signup"
              className="inline-flex min-h-11 items-center font-semibold text-foreground underline-offset-2 hover:underline sm:min-h-0"
            >
              Create an account
            </Link>
          </p>
          <p className="text-xs">
            Hiring creators or actors?{" "}
            <Link
              href="/auth/signup?role=company"
              className="inline-flex min-h-11 items-center font-semibold text-foreground underline-offset-2 hover:underline sm:min-h-0"
            >
              Sign up as a company
            </Link>
          </p>
        </div>
      </div>
    </AuthLayout>
  );
}

export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
