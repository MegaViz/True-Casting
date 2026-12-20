"use client";

/**
 * Reset-password page: consumes the link emailed by forgot-password
 * (single-use, 15-minute expiry). The token travels in the URL fragment
 * (#token=...), which never reaches server logs or Referer; it is removed from
 * the address bar at once. The old ?token= form is still read for one release.
 * An account with two-factor authentication also needs an authenticator or
 * recovery code (an emailed code does not count).
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, m } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthLayout } from "@/app/(app)/auth/components/auth-layout";
import { PasswordInput } from "@/app/(app)/auth/reset-password/components/password-input";
import { readResetToken } from "@/app/(app)/auth/reset-password/utils/reset-token";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Shield, ShieldCheck } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage as apiErrorMessage, hasCode } from "@/lib/api/errors";
import {
  buildPasswordSchema,
  PASSWORDS_MATCH_ERROR,
  passwordsMatch,
} from "@/lib/password-strength";
import { showToast } from "@/lib/toast/toast-api";
import { authRequests } from "@/services/auth";

// Form validation schema
const resetPasswordSchema = z
  .object({
    newPassword: buildPasswordSchema(),
    confirmPassword: z.string(),
  })
  .refine(passwordsMatch("newPassword"), PASSWORDS_MATCH_ERROR);

type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

const variants = {
  enter: (dir: "forward" | "back") => ({
    x: dir === "forward" ? 40 : -40,
    opacity: 0,
    scale: 0.96,
  }),
  center: { x: 0, opacity: 1, scale: 1 },
  exit: (dir: "forward" | "back") => ({
    x: dir === "forward" ? -40 : 40,
    opacity: 0,
    scale: 0.96,
  }),
};

const transition = { duration: 0.45, ease: [0.25, 1, 0.5, 1] as const };

export default function ResetPasswordPage() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [needsSecondFactor, setNeedsSecondFactor] = useState(false);
  const [useRecovery, setUseRecovery] = useState(false);
  const [secondFactor, setSecondFactor] = useState("");
  const [surface, setSurface] = useState<"STAFF" | "MEMBER">("MEMBER");

  const form = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    mode: "onChange",
  });

  // Read the token from the fragment (or the legacy query), then clear it from the address bar.
  useEffect(() => {
    const tokenParam = readResetToken(
      window.location.hash,
      window.location.search,
    );
    if (tokenParam) {
      setToken(tokenParam);
      window.history.replaceState(null, "", window.location.pathname);
    } else {
      setTokenError(
        "No reset token provided. Please use the link from your email.",
      );
    }
  }, []);

  const handleSubmit = async (data: ResetPasswordFormData) => {
    if (!token) {
      setTokenError(
        "Invalid reset token. Please request a new password reset.",
      );
      return;
    }

    if (needsSecondFactor) {
      const value = secondFactor.trim();
      if (!useRecovery && !/^\d{6}$/.test(value)) {
        form.setError("newPassword", {
          type: "manual",
          message: "Enter the 6-digit code from your authenticator app.",
        });
        return;
      }
      if (useRecovery && value.length < 8) {
        form.setError("newPassword", {
          type: "manual",
          message: "Enter one of your recovery codes.",
        });
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const result = await authRequests.resetPassword({
        token,
        newPassword: data.newPassword,
        ...(needsSecondFactor
          ? useRecovery
            ? { recoveryCode: secondFactor.trim() }
            : { code: secondFactor.trim() }
          : {}),
      });
      setSurface(result?.surface ?? "MEMBER");
      showToast({
        type: "success",
        payload: {
          title: "Password reset successful",
          message:
            "Your password has been updated. You can now sign in with your new password.",
        },
      });
      setDirection("forward");
      setIsSuccess(true);
    } catch (error: unknown) {
      const errorMessage = apiErrorMessage(
        error,
        "Failed to reset password. Please try again.",
      );
      if (hasCode(error, "RESET_SECOND_FACTOR_REQUIRED")) {
        // The link is still valid: ask for the second factor and send again.
        setNeedsSecondFactor(true);
        setSecondFactor("");
      } else if (hasCode(error, "MFA_CODE_INVALID", "MFA_LOCKED")) {
        setSecondFactor("");
        form.setError("newPassword", {
          type: "manual",
          message: errorMessage,
        });
      } else if (hasCode(error, "INVALID_TOKEN")) {
        setTokenError(
          "This password reset link is invalid, expired or already used. Please request a new password reset.",
        );
      } else {
        form.setError("newPassword", {
          type: "manual",
          message: errorMessage,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderContent = () => {
    if (tokenError) {
      return (
        <m.div
          key="error"
          custom={direction}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={transition}
          layout
        >
          <div className="flex items-center justify-center mb-6 animate-fade-in-up animate-stagger-2">
            <div className="h-14 w-14 rounded-full bg-red-500/10 flex items-center justify-center">
              <Shield className="h-7 w-7 text-red-500" />
            </div>
          </div>
          <div className="animate-fade-in-up animate-stagger-3">
            <AuthHeader
              title="Invalid link"
              subtitle="This password reset link is not valid or has expired"
            />
          </div>

          <div className="space-y-6 mt-6">
            <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg animate-fade-in-up animate-stagger-4">
              <div className="flex flex-col gap-3">
                <div>
                  <h6 className="font-semibold text-[14px] text-red-600 dark:text-red-500">
                    Reset Link Issue
                  </h6>
                  <p className="text-[13px] text-red-600/80 dark:text-red-500/80 mb-3 mt-1">
                    {tokenError}
                  </p>
                  <div className="text-xs text-red-600/70 dark:text-red-500/70 space-y-1 font-medium">
                    <p>• Password reset links expire after 15 minutes</p>
                    <p>• Each link can only be used once</p>
                    <p>• Links become invalid if a new reset is requested</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3 animate-fade-in-up animate-stagger-5">
              <Link href="/auth/forgot-password" className="block w-full">
                <Button
                  type="button"
                  size="lg"
                  className="w-full rounded-md font-semibold"
                >
                  Request New Reset Link
                </Button>
              </Link>

              <Link href="/auth/sign-in" className="w-full flex justify-center">
                <Button
                  type="button"
                  variant="ghost"
                  size="lg"
                  className="w-full rounded-md font-semibold text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Sign In
                </Button>
              </Link>
            </div>
          </div>
        </m.div>
      );
    }

    if (isSuccess) {
      return (
        <m.div
          key="success"
          custom={direction}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={transition}
          layout
        >
          <div className="animate-fade-in-up animate-stagger-2">
            <AuthHeader
              title="Password updated"
              subtitle="Sign in with your new password."
            />
          </div>

          <div className="space-y-6 mt-6">
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-lg animate-fade-in-up animate-stagger-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 flex-shrink-0 rounded-full bg-emerald-500/20 flex items-center justify-center">
                  <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-500" />
                </div>
                <div>
                  <h6 className="font-semibold text-[14px] text-emerald-700 dark:text-emerald-300">
                    Password Reset Complete
                  </h6>
                  <p className="text-[13px] text-emerald-600/80 dark:text-emerald-400/80 mt-1">
                    Your account is now secured with your new password
                  </p>
                </div>
              </div>
            </div>

            <div className="animate-fade-in-up animate-stagger-4">
              <Link
                href={surface === "STAFF" ? "/auth/staff" : "/auth/sign-in"}
                className="block w-full"
              >
                <Button
                  type="button"
                  size="lg"
                  className="w-full rounded-md font-semibold"
                >
                  Continue to Sign In
                </Button>
              </Link>
            </div>
          </div>
        </m.div>
      );
    }

    return (
      <m.div
        key="form"
        custom={direction}
        variants={variants}
        initial="enter"
        animate="center"
        exit="exit"
        transition={transition}
        layout
      >
        <div className="animate-fade-in-up animate-stagger-2">
          <AuthHeader
            title="Set new password"
            subtitle={
              needsSecondFactor
                ? "This account uses two-factor authentication. Enter a code to finish."
                : "Use at least the required length. A passphrase works well."
            }
          />
        </div>

        <form
          onSubmit={form.handleSubmit(handleSubmit)}
          className="space-y-6 mt-6"
        >
          <div className="space-y-5">
            <div className="animate-fade-in-up animate-stagger-3">
              <Label
                htmlFor="newPassword"
                className="text-sm text-muted-foreground block mb-1"
                required
              >
                New password
              </Label>
              <PasswordInput
                id="newPassword"
                autoFocus
                showStrength
                error={form.formState.errors.newPassword?.message}
                {...form.register("newPassword")}
                placeholder="At least 8 characters"
              />
            </div>

            <div className="animate-fade-in-up animate-stagger-4">
              <Label
                htmlFor="confirmPassword"
                className="text-sm text-muted-foreground block mb-1"
                required
              >
                Confirm password
              </Label>
              <PasswordInput
                id="confirmPassword"
                error={form.formState.errors.confirmPassword?.message}
                {...form.register("confirmPassword")}
                placeholder="Repeat your password"
              />
            </div>

            {needsSecondFactor && (
              <div className="space-y-1.5 animate-fade-in-up">
                <Label
                  htmlFor="secondFactor"
                  className="text-sm text-muted-foreground block"
                  required
                >
                  {useRecovery
                    ? "One of your recovery codes"
                    : "Code from your authenticator app"}
                </Label>
                <Input
                  id="secondFactor"
                  autoFocus
                  inputMode={useRecovery ? "text" : "numeric"}
                  autoComplete="one-time-code"
                  maxLength={useRecovery ? 32 : 6}
                  value={secondFactor}
                  onChange={(event) =>
                    setSecondFactor(
                      useRecovery
                        ? event.target.value
                        : event.target.value.replace(/\D/g, ""),
                    )
                  }
                />
                <button
                  type="button"
                  className="text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setUseRecovery(!useRecovery);
                    setSecondFactor("");
                  }}
                >
                  {useRecovery
                    ? "Use my authenticator code"
                    : "Use a recovery code instead"}
                </button>
              </div>
            )}

            <div className="animate-fade-in-up animate-stagger-5">
              <Button
                type="submit"
                size="lg"
                loading={isSubmitting}
                loadingText="Updating Password..."
                className="w-full rounded-md font-semibold"
              >
                Update Password
              </Button>
            </div>
          </div>
        </form>
      </m.div>
    );
  };

  return (
    <AuthLayout enableTopGradient>
      <AnimatePresence mode="popLayout" custom={direction} initial={false}>
        {renderContent()}
      </AnimatePresence>
    </AuthLayout>
  );
}
