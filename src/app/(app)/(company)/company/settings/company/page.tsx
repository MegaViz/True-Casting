"use client";

/** Company admins: brand profile, GST billing details, public page and business verification. */
import Link from "next/link";
import { CompanyProfileForm } from "@/app/(app)/(company)/company/settings/company/components/company-profile-form";
import { RepresentativeIdSection } from "@/app/(app)/(company)/company/settings/company/components/representative-id";
import { HandleEditor } from "@/components/common/handle-editor";
import { PageHeaderActions, Section } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { ShieldCheck } from "@/components/ui/icons";
import { FormSkeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useMe } from "@/services/account";
import { useCompany } from "@/services/company";

export default function CompanyProfileSettingsPage() {
  const me = useMe();
  const owner = me.data?.companyRole !== "MEMBER";
  const company = useCompany(owner);

  if (!me.data) return <FormSkeleton rows={5} />;
  if (!owner)
    return (
      <p className="text-sm text-muted-foreground">
        Only company admins can edit the company profile.
      </p>
    );

  return (
    <div className="min-w-0 space-y-4">
      {company.data && (
        <>
          <PageHeaderActions>
            <StatusBadge
              status={company.data.verificationStatus}
              label={company.data.verified ? "Verified company" : undefined}
            />
            {!company.data.verified && (
              <Button size="sm" asChild>
                <Link href="/company/onboarding/verification">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  Verify business
                </Link>
              </Button>
            )}
          </PageHeaderActions>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5 lg:hidden">
            <StatusBadge
              status={company.data.verificationStatus}
              label={company.data.verified ? "Verified company" : undefined}
            />
            {!company.data.verified && (
              <Button size="sm" asChild>
                <Link href="/company/onboarding/verification">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  Verify business
                </Link>
              </Button>
            )}
          </div>
        </>
      )}
      <Section title="Company profile & GST details">
        {company.isLoading ? (
          <FormSkeleton rows={5} />
        ) : (
          <CompanyProfileForm company={company.data} />
        )}
      </Section>
      {company.data && (
        <Section
          title="Public profile"
          description="Your company page lists your live opportunities. Billing and GST details stay private."
        >
          <HandleEditor
            kind="company"
            handle={company.data.handle}
            nextChangeAt={company.data.nextHandleChangeAt}
            suggestFrom={company.data.companyName}
          />
        </Section>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <RepresentativeIdSection />
        <Section
          title="Business verification"
          description="Verified companies unlock Casting Calls and minor profiles."
        >
          {company.data ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-lg border border-border/80 bg-surface-raised/50 p-3">
                <span className="text-muted-foreground">Status</span>
                <StatusBadge
                  status={company.data.verificationStatus}
                  label={company.data.verified ? "Verified" : undefined}
                />
              </div>
              {!company.data.verified &&
                company.data.verificationStatus !== "UNDER_REVIEW" && (
                  <Button size="sm" className="w-full" asChild>
                    <Link href="/company/onboarding/verification">
                      <ShieldCheck className="h-4 w-4" aria-hidden />
                      Complete verification
                    </Link>
                  </Button>
                )}
              {company.data.verificationStatus === "UNDER_REVIEW" && (
                <p className="text-xs text-muted-foreground">
                  Our team is reviewing your documents and will update you
                  shortly.
                </p>
              )}
            </div>
          ) : (
            <FormSkeleton rows={2} />
          )}
        </Section>
      </div>
    </div>
  );
}
