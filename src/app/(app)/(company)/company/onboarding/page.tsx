"use client";

/**
 * Company onboarding (resume point for the web sign-up and for companies that
 * signed up in the app): company details → business proof, the same two
 * steps, fields and rules as the mobile app. The step comes from
 * GET /me/onboarding; business proof is required and reviewed by an admin.
 */
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MaintenanceBanner } from "@/components/common/account-screens";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { OnboardingLayout } from "@/components/common/auth/onboarding-layout";
import {
  BusinessProofStep,
  CompanyDetailsStep,
} from "@/components/common/onboarding/company-setup-steps";
import {
  CompanyPreferencesStep,
  CompanyWorkStep,
} from "@/components/common/onboarding/company-work-steps";
import { Section } from "@/components/common/page-parts";
import { SignOutConfirmDialog } from "@/components/common/sign-out-confirm-dialog";
import { Button } from "@/components/ui/button";
import { ErrorPanel } from "@/components/ui/query-state";
import { FormSkeleton } from "@/components/ui/skeleton";
import { MEMBER_SIGN_IN } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { useOnboarding } from "@/services/account";
import { useCompany } from "@/services/company";

type StepId = "company" | "work" | "preferences" | "verification";

const STEPS = [
  { id: "company", label: "Company details" },
  { id: "work", label: "Your work" },
  { id: "preferences", label: "Preferences" },
  { id: "verification", label: "Business verification" },
] as const;

const PROGRESS_STEPS = [{ id: "access", label: "Your access" }, ...STEPS];

const COPY: Record<StepId, { title: string; description: string }> = {
  company: {
    title: "Tell us about your company",
    description:
      "Use official details so talent can see who is behind each opportunity.",
  },
  work: {
    title: "Your work",
    description:
      "Tell talent who you are and what kind of creative work you produce.",
  },
  preferences: {
    title: "Preferences",
    description: "Tell us where and how you like to hire.",
  },
  verification: {
    title: "Team, contact & business verification",
    description:
      "Confirm authorized business details so your campaigns carry a trusted-company badge.",
  },
};

export default function OnboardingPage() {
  const router = useRouter();
  const { signOut, user } = useAuth();
  const company = useCompany();
  const onboarding = useOnboarding();
  const [step, setStep] = useState<StepId | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [savingLater, setSavingLater] = useState(false);
  const saveDraftRef = useRef<(() => Promise<void>) | null>(null);
  const registerSaveDraft = useCallback((fn: (() => Promise<void>) | null) => {
    saveDraftRef.current = fn;
  }, []);

  useEffect(() => {
    if (step === null && onboarding.data)
      setStep(
        onboarding.data.step === "VERIFICATION" ? "verification" : "company",
      );
  }, [onboarding.data, step]);

  const signOutButton = (
    <div className="flex items-center gap-2">
      <Button
        variant="ghost"
        size="sm"
        loading={savingLater}
        onClick={async () => {
          setSavingLater(true);
          try {
            await saveDraftRef.current?.();
          } finally {
            router.replace("/company" as Route);
          }
        }}
      >
        Save &amp; finish later
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setConfirmSignOut(true)}>
        Sign out
      </Button>
      <SignOutConfirmDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        onConfirm={() =>
          signOut().finally(() => {
            router.replace(MEMBER_SIGN_IN as Route);
          })
        }
      />
    </div>
  );

  if (company.isLoading || onboarding.isLoading || step === null)
    return (
      <OnboardingLayout steps={PROGRESS_STEPS} headerAction={signOutButton}>
        <Section>
          <FormSkeleton rows={4} />
        </Section>
      </OnboardingLayout>
    );
  if (company.error || !company.data)
    return (
      <OnboardingLayout steps={PROGRESS_STEPS} headerAction={signOutButton}>
        <ErrorPanel error={company.error} onRetry={() => company.refetch()} />
      </OnboardingLayout>
    );

  return (
    <OnboardingLayout
      steps={PROGRESS_STEPS}
      current={step}
      onBack={
        step === "company"
          ? undefined
          : () => setStep(STEPS[STEPS.findIndex((s) => s.id === step) - 1].id)
      }
      banner={<MaintenanceBanner className="mx-0 mt-0" />}
      headerAction={signOutButton}
    >
      <div className="space-y-5">
        <AuthHeader
          eyebrow="Set up your workspace"
          title={COPY[step].title}
          subtitle={COPY[step].description}
        />
        <Section>
          {step === "company" ? (
            <CompanyDetailsStep
              company={company.data}
              initialDetails={{
                representativeName: [user?.firstName, user?.lastName]
                  .filter(Boolean)
                  .join(" "),
                workEmail: user?.email ?? "",
              }}
              onSaved={() => {
                onboarding.refetch();
                setStep("work");
              }}
              registerSaveDraft={registerSaveDraft}
            />
          ) : step === "work" ? (
            <CompanyWorkStep
              company={company.data}
              onSaved={() => setStep("preferences")}
              registerSaveDraft={registerSaveDraft}
            />
          ) : step === "preferences" ? (
            <CompanyPreferencesStep
              company={company.data}
              onSaved={() => setStep("verification")}
              registerSaveDraft={registerSaveDraft}
            />
          ) : (
            <BusinessProofStep
              onBack={() => setStep("preferences")}
              onDone={() => router.replace("/company" as Route)}
              registerSaveDraft={registerSaveDraft}
            />
          )}
        </Section>
      </div>
    </OnboardingLayout>
  );
}
