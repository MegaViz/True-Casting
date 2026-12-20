"use client";

/**
 * Profile setup wizard (same steps as the mobile app): basic details, roles,
 * what you are open to, creator and/or casting details, rates, ID verification.
 */
import { useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  type ComponentType,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BasicStep,
  CastingStep,
  CreatorStep,
  INFLUENCER,
  KycStep,
  OpenToStep,
  RatesStep,
  RolesStep,
  type StepProps,
} from "@/app/(app)/(talent)/home/components/setup-steps";
import { MaintenanceBanner } from "@/components/common/account-screens";
import { AuthHeader } from "@/components/common/auth/auth-header";
import { OnboardingLayout } from "@/components/common/auth/onboarding-layout";
import { Section } from "@/components/common/page-parts";
import { SignOutConfirmDialog } from "@/components/common/sign-out-confirm-dialog";
import { Button } from "@/components/ui/button";
import { ErrorPanel } from "@/components/ui/query-state";
import { FormSkeleton } from "@/components/ui/skeleton";
import { keys } from "@/lib/api/keys";
import type { OnboardingStep } from "@/lib/api/types";
import { MEMBER_SIGN_IN } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { useCatalog } from "@/services/catalog";
import { useTalentMe } from "@/services/talent-me";

type StepId =
  | "basic"
  | "roles"
  | "open-to"
  | "creator"
  | "casting"
  | "rates"
  | "kyc";

const META: Record<
  StepId,
  { title: string; subtitle: string; Component: ComponentType<StepProps> }
> = {
  basic: {
    title: "Basic details",
    subtitle: "Start with the details people will see on your profile.",
    Component: BasicStep,
  },
  roles: {
    title: "What do you do?",
    subtitle: "Choose every role that describes your work.",
    Component: RolesStep,
  },
  "open-to": {
    title: "What are you open to?",
    subtitle: "Pick the opportunities you want to discover.",
    Component: OpenToStep,
  },
  creator: {
    title: "Creator details",
    subtitle: "Connect your channels and show brands your work.",
    Component: CreatorStep,
  },
  casting: {
    title: "Casting details",
    subtitle: "Help casting teams see where you fit.",
    Component: CastingStep,
  },
  rates: {
    title: "My rates",
    subtitle: "Set clear expectations. You can always negotiate.",
    Component: RatesStep,
  },
  kyc: {
    title: "ID verification",
    subtitle: "A verified identity builds trust with every application.",
    Component: KycStep,
  },
};

const FROM_BACKEND: Partial<Record<OnboardingStep, StepId>> = {
  BASIC_DETAILS: "basic",
  CATEGORIES: "roles",
  INTERESTS: "open-to",
  CREATOR: "creator",
  CASTING: "casting",
  RATES: "rates",
  KYC: "kyc",
};

const stepItem = (id: StepId) => ({ id, label: META[id].title });

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { signOut } = useAuth();
  const me = useTalentMe();
  const catalog = useCatalog();
  const [override, setOverride] = useState<StepId | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [savingLater, setSavingLater] = useState(false);
  const saveDraftRef = useRef<(() => Promise<void>) | null>(null);
  const registerSaveDraft = useCallback((fn: (() => Promise<void>) | null) => {
    saveDraftRef.current = fn;
  }, []);

  const steps = useMemo<StepId[]>(() => {
    const codes = me.data?.categoryCodes ?? [];
    const creator = codes.includes(INFLUENCER);
    const casting = codes.some((c) => c !== INFLUENCER);
    return [
      "basic",
      "roles",
      "open-to",
      ...(creator ? (["creator"] as const) : []),
      ...(casting ? (["casting"] as const) : []),
      "rates",
      "kyc",
    ];
  }, [me.data?.categoryCodes]);

  const signOutButton = (
    <div className="flex items-center gap-2">
      <Button
        variant="ghost"
        size="sm"
        disabled={!me.data || savingLater}
        loading={savingLater}
        onClick={async () => {
          setSavingLater(true);
          try {
            await saveDraftRef.current?.();
          } finally {
            router.replace("/home/opportunities" as Route);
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

  if (me.isLoading || catalog.isLoading)
    return (
      <OnboardingLayout steps={[]} headerAction={signOutButton}>
        <Section>
          <FormSkeleton rows={5} />
        </Section>
      </OnboardingLayout>
    );
  if (me.error || !me.data || !catalog.data)
    return (
      <OnboardingLayout steps={[]} headerAction={signOutButton}>
        <ErrorPanel
          error={me.error ?? catalog.error}
          onRetry={() => me.refetch()}
        />
      </OnboardingLayout>
    );

  const backendStep = FROM_BACKEND[me.data.onboarding.step] ?? "basic";
  const idSubmitted =
    me.data.kycStatus === "PENDING" || me.data.kycStatus === "APPROVED";
  if (
    !override &&
    (me.data.onboarding.step === "DONE" ||
      (backendStep === "kyc" && idSubmitted && !me.data.isMinor))
  )
    return (
      <OnboardingLayout
        steps={steps.map(stepItem)}
        headerAction={signOutButton}
      >
        <div className="space-y-5">
          <AuthHeader
            eyebrow="Profile submitted"
            title="Your profile is under verification"
            subtitle="Our team is reviewing your ID and will contact you once it is approved. This usually takes up to 24 hours."
          />
          <Section>
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                You can browse opportunities in the meantime. Applying unlocks
                as soon as your profile is approved, and we will notify you.
              </p>
              <div className="flex justify-end">
                <Button onClick={() => router.replace("/home" as Route)}>
                  Explore opportunities
                </Button>
              </div>
            </div>
          </Section>
        </div>
      </OnboardingLayout>
    );
  const current = override && steps.includes(override) ? override : backendStep;
  const index = Math.max(0, steps.indexOf(current));
  const { title, subtitle, Component } = META[current];
  const last = index === steps.length - 1;

  const next = async () => {
    if (last) {
      await queryClient.invalidateQueries({ queryKey: keys.me });
      await queryClient.invalidateQueries({ queryKey: keys.talentMe });
      router.replace("/home" as Route);
      return;
    }
    setOverride(steps[index + 1]);
  };

  return (
    <OnboardingLayout
      steps={steps.map(stepItem)}
      current={current}
      onBack={index > 0 ? () => setOverride(steps[index - 1]) : undefined}
      banner={<MaintenanceBanner className="mx-0 mt-0" />}
      headerAction={signOutButton}
    >
      <div className="space-y-5">
        <AuthHeader
          eyebrow="Set up your profile · steps vary by selected roles"
          title={title}
          subtitle={subtitle}
        />
        <p className="text-sm text-muted-foreground">
          Progress on completed steps is saved. Click Save &amp; finish later to
          save any valid changes on this step and browse opportunities.
        </p>
        <Section>
          <Component
            key={current}
            profile={me.data}
            catalog={catalog.data}
            onDone={next}
            submitLabel={last ? "Finish profile" : "Continue"}
            registerSaveDraft={registerSaveDraft}
          />
        </Section>
      </div>
    </OnboardingLayout>
  );
}
