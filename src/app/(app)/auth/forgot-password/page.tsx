"use client";

/**
 * Forgot-password page: emails a single-use reset link (15 min expiry per the
 * success copy). The error message is deliberately identical for unknown
 * emails so the endpoint cannot be used to enumerate accounts.
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, m } from "framer-motion";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthLayout } from "@/app/(app)/auth/components/auth-layout";
import { FloatingLabelInput } from "@/app/(app)/auth/forgot-password/components/floating-input";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Mail } from "@/components/ui/icons";
import { errorMessage as apiErrorMessage } from "@/lib/api/errors";
import { showToast } from "@/lib/toast/toast-api";
import { authRequests } from "@/services/auth";

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .email("Please enter a valid email address")
    .min(1, "Email is required")
    .max(254, "Email address is too long")
    .transform((val) => val.toLowerCase().trim()),
});

type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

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

export default function ForgotPasswordPage() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [direction, setDirection] = useState<"forward" | "back">("forward");

  const form = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: "onChange",
  });

  const handleSubmit = async (data: ForgotPasswordFormData) => {
    try {
      setIsSubmitting(true);
      await authRequests.requestPasswordReset(data.email);
      // The same words for every address: nothing here says whether an account exists.
      showToast({
        type: "success",
        payload: {
          title: "Request received",
          message:
            "If an account exists for that address, a link is on its way.",
        },
      });
      setSubmittedEmail(data.email);
      setDirection("forward");
      setIsSubmitted(true);
    } catch (error: unknown) {
      // Rate-limit and network errors say nothing about the account, so show them honestly.
      form.setError("email", {
        type: "manual",
        message: apiErrorMessage(
          error,
          "We could not send the request. Please try again.",
        ),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setDirection("back");
    setIsSubmitted(false);
    form.reset();
  };

  return (
    <AuthLayout enableTopGradient>
      <AnimatePresence mode="popLayout" custom={direction} initial={false}>
        {!isSubmitted ? (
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
                title="Reset your password"
                subtitle="Enter your email and we'll send a reset link."
              />
            </div>

            <form
              onSubmit={form.handleSubmit(handleSubmit)}
              noValidate
              className="space-y-6 mt-6"
            >
              <div className="space-y-5">
                <div className="animate-fade-in-up animate-stagger-3">
                  <FloatingLabelInput
                    label="Email address"
                    required
                    id="email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    startIcon={<Mail className="h-4 w-4" />}
                    error={form.formState.errors.email?.message}
                    {...form.register("email")}
                  />
                </div>

                <div className="animate-fade-in-up animate-stagger-4">
                  <Button
                    type="submit"
                    size="lg"
                    loading={isSubmitting}
                    loadingText="Sending Reset Link..."
                    className="w-full rounded-md font-semibold"
                  >
                    Send Reset Link
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-center pt-2 animate-fade-in-up animate-stagger-5">
                <Link
                  href="/auth/sign-in"
                  className="text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Sign In
                </Link>
              </div>
            </form>
          </m.div>
        ) : (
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
                title="Check your email"
                subtitle="If an account exists for that address, a reset link is on its way. It expires shortly, so use it soon."
              />
            </div>

            <div className="space-y-6 mt-6">
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-lg animate-fade-in-up animate-stagger-3">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 mt-0.5 flex-shrink-0 rounded-full bg-emerald-500/20 flex items-center justify-center">
                    <Mail className="h-5 w-5 text-emerald-600 dark:text-emerald-500" />
                  </div>
                  <div>
                    <h6 className="font-semibold text-[14px] text-emerald-700 dark:text-emerald-400">
                      Request received
                    </h6>
                    <p className="text-[13px] text-emerald-600/80 dark:text-emerald-400/80 leading-relaxed mt-1">
                      If an account exists for <strong>{submittedEmail}</strong>
                      , a reset link is on its way. It works once and expires in
                      15 minutes. If the account uses two-factor authentication,
                      keep your authenticator app or a recovery code ready.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3 animate-fade-in-up animate-stagger-4">
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="w-full rounded-md font-semibold"
                  onClick={resetForm}
                >
                  Send Another Email
                </Button>

                <Link
                  href="/auth/sign-in"
                  className="w-full flex justify-center"
                >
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
        )}
      </AnimatePresence>
    </AuthLayout>
  );
}
