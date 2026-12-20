"use client";

/**
 * Verify-email page: consumes the ?token=... link emailed at sign-up
 * (single-use, 24-hour expiry) and reports the outcome.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AuthLayout } from "@/app/(app)/auth/components/auth-layout";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Loader2, Shield, ShieldCheck } from "@/components/ui/icons";
import { errorMessage } from "@/lib/api/errors";
import { authRequests } from "@/services/auth";

type Status = "verifying" | "success" | "error";

export default function VerifyEmailPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState<Status>(token ? "verifying" : "error");
  const [message, setMessage] = useState(
    token
      ? ""
      : "No verification token provided. Use the link from your email.",
  );
  // Tokens are single-use: guard against React strict-mode double invocation.
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    authRequests
      .verifyEmail(token)
      .then(() => setStatus("success"))
      .catch((error: unknown) => {
        setMessage(
          errorMessage(
            error,
            "This verification link is invalid or has expired.",
          ),
        );
        setStatus("error");
      });
  }, [token]);

  return (
    <AuthLayout enableTopGradient>
      {status === "verifying" && (
        <div className="flex flex-col items-center gap-4 py-6 animate-fade-in-up animate-stagger-2">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <AuthHeader
            title="Verifying your email"
            subtitle="This only takes a moment."
            align="center"
          />
        </div>
      )}

      {status === "success" && (
        <div>
          <div className="animate-fade-in-up animate-stagger-2">
            <AuthHeader
              title="Email verified"
              subtitle="Your account is ready. Sign in to continue."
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
                    Verification Complete
                  </h6>
                  <p className="text-[13px] text-emerald-600/80 dark:text-emerald-400/80 mt-1">
                    Your email address has been confirmed
                  </p>
                </div>
              </div>
            </div>
            <div className="animate-fade-in-up animate-stagger-4">
              <Link href="/auth/sign-in" className="block w-full">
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
        </div>
      )}

      {status === "error" && (
        <div>
          <div className="flex items-center justify-center mb-6 animate-fade-in-up animate-stagger-2">
            <div className="h-14 w-14 rounded-full bg-red-500/10 flex items-center justify-center">
              <Shield className="h-7 w-7 text-red-500" />
            </div>
          </div>
          <div className="animate-fade-in-up animate-stagger-3">
            <AuthHeader
              title="Invalid link"
              subtitle="This verification link is not valid or has expired"
            />
          </div>
          <div className="space-y-6 mt-6">
            <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-lg animate-fade-in-up animate-stagger-4">
              <h6 className="font-semibold text-[14px] text-red-600 dark:text-red-500">
                Verification Link Issue
              </h6>
              <p className="text-[13px] text-red-600/80 dark:text-red-500/80 mt-1">
                {message}
              </p>
              <div className="text-xs text-red-600/70 dark:text-red-500/70 space-y-1 font-medium mt-3">
                <p>• Verification links expire after 24 hours</p>
                <p>• Each link can only be used once</p>
                <p>• Sign in to request a new verification email</p>
              </div>
            </div>
            <div className="animate-fade-in-up animate-stagger-5">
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
        </div>
      )}
    </AuthLayout>
  );
}
