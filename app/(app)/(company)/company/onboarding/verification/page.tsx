"use client";

/** Business proof on its own (linked from the approval notice and notifications). */
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthHeader } from "@/components/auth/auth-header";
import { OnboardingLayout } from "@/components/auth/onboarding-layout";
import { BusinessProofStep } from "@/components/company/company-setup-steps";
import { MaintenanceBanner } from "@/components/shared/account-screens";
import { Section } from "@/components/shared/page-parts";
import { Button } from "@/components/ui/button";

const STEPS = [
  { id: "company", label: "Company details" },
  { id: "work", label: "Your work" },
  { id: "preferences", label: "Preferences" },
  { id: "verification", label: "Business verification" },
];

export default function VerificationPage() {
  const router = useRouter();
  return (
    <OnboardingLayout
      steps={STEPS}
      current="verification"
      banner={<MaintenanceBanner className="mx-0 mt-0" />}
      headerAction={
        <Button variant="outline" size="sm" asChild>
          <Link href="/company">Back to workspace</Link>
        </Button>
      }
    >
      <div className="space-y-5">
        <AuthHeader
          eyebrow="Business verification"
          title="Verify your business"
          subtitle="Our team approves every company by hand after reviewing the proof. Publishing listings and unlocking chats open once you are approved."
        />
        <Section>
          <BusinessProofStep
            onDone={() => router.replace("/company" as Route)}
          />
        </Section>
      </div>
    </OnboardingLayout>
  );
}
