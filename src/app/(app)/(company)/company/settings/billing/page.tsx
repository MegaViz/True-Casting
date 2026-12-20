"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BillingDetailsFields,
  useBillingState,
} from "@/app/(app)/(company)/company/components/billing-details";
import { PageTitle, Section } from "@/components/common/page-parts";
import { ProfilePageSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { Receipt } from "@/components/ui/icons";
import { ErrorPanel } from "@/components/ui/query-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { errorMessage } from "@/lib/api/errors";
import { useCompany, useUpdateCompany } from "@/services/company";

export default function CompanyBillingSettingsPage() {
  const company = useCompany();
  const update = useUpdateCompany();
  const [billing, setBilling] = useBillingState();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  if (company.isLoading) return <ProfilePageSkeleton />;
  if (company.error || !company.data) {
    return (
      <ErrorPanel error={company.error} onRetry={() => company.refetch()} />
    );
  }

  const c = company.data;

  async function saveBilling(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);

    if (!/^\d{2}$/.test(billing.stateCode)) {
      setError("Choose the billing state (needed for GST).");
      return;
    }
    const anyAddress = Boolean(
      billing.line1 || billing.city || billing.pincode,
    );
    if (
      anyAddress &&
      !(
        billing.line1.trim() &&
        billing.city.trim() &&
        /^\d{6}$/.test(billing.pincode.trim())
      )
    ) {
      setError(
        "Complete all address fields with a 6-digit PIN code, or leave the address empty.",
      );
      return;
    }
    if (!c.categoryCode || !c.cityId || !c.workEmail) {
      setError(
        "Complete your basic Company profile (category, city, work email) first.",
      );
      return;
    }

    try {
      await update.mutateAsync({
        companyName: c.companyName,
        representativeName: c.representativeName || c.companyName,
        designation: c.designation,
        workEmail: c.workEmail,
        categoryCode: c.categoryCode,
        cityId: c.cityId,
        website: c.website,
        about: c.about,
        hiringTypes: c.hiringTypes,
        hiringCityIds: c.hiringCityIds,
        budgetRange: c.budgetRange,
        languageCodes: c.languageCodes,
        verifiedFirst: c.verifiedFirst,
        billingStateCode: billing.stateCode,
        billingAddress: anyAddress
          ? {
              line1: billing.line1.trim(),
              city: billing.city.trim(),
              pincode: billing.pincode.trim(),
            }
          : null,
      });
      setSaved(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      <PageTitle
        title="Billing details"
        description="Registered entity, GST billing state and invoice address used on every tax invoice."
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link href="/company/wallet/orders">
              <Receipt className="h-3.5 w-3.5" />
              GST invoices
            </Link>
          </Button>
        }
      />

      <Section>
        <form onSubmit={saveBilling} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-raised/50 px-3.5 py-2.5 text-xs">
            <span>
              Business verification status:{" "}
              <StatusBadge status={c.verificationStatus} />
            </span>
            <Link
              href="/company/settings/company"
              className="font-semibold text-brand hover:underline"
            >
              Manage company profile &amp; GST verification →
            </Link>
          </div>

          <BillingDetailsFields
            value={billing}
            onChange={(next) => {
              setBilling(next);
              setSaved(false);
            }}
          />

          {error && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {error}
            </p>
          )}
          {saved && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Billing details saved.
            </p>
          )}

          <div className="flex justify-end">
            <Button type="submit" loading={update.isPending}>
              Save billing details
            </Button>
          </div>
        </form>
      </Section>
    </div>
  );
}
