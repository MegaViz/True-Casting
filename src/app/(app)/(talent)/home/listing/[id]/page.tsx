"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ApplyForm } from "@/app/(app)/(talent)/home/components/apply-form";
import { ApprovalNotice } from "@/components/common/approval-notice";
import { ListingView } from "@/components/common/listing-view";
import { PageHeaderActions, PageTitle } from "@/components/common/page-parts";
import { ReportDialog } from "@/components/common/report-dialog";
import { ListingDetailSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Flag } from "@/components/ui/icons";
import { ErrorPanel } from "@/components/ui/query-state";
import { formatPaise } from "@/lib/format";
import { useListingDetail, useTalentMe } from "@/services/talent-me";

export default function MemberListingPage() {
  const { id } = useParams<{ id: string }>();
  const listing = useListingDetail(id);
  const me = useTalentMe();
  const [reporting, setReporting] = useState(false);

  if (listing.isLoading) return <ListingDetailSkeleton />;
  if (listing.error || !listing.data) {
    return (
      <ErrorPanel error={listing.error} onRetry={() => listing.refetch()} />
    );
  }
  const data = listing.data;
  const approved = !me.data || me.data.kycStatus === "APPROVED";

  const headerActions = (
    <>
      <Button variant="ghost" size="sm" asChild>
        <Link href="/home/opportunities">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Opportunities
        </Link>
      </Button>
      <Button variant="outline" size="sm" onClick={() => setReporting(true)}>
        <Flag className="h-3.5 w-3.5" aria-hidden />
        Report listing
      </Button>
    </>
  );

  return (
    <div className="space-y-4">
      <PageHeaderActions>{headerActions}</PageHeaderActions>

      <PageTitle
        title={
          data.title ||
          (data.type === "COLLAB" ? "Brand Collab" : "Casting Call")
        }
        description={data.company.name}
        actions={<div className="flex gap-2 lg:hidden">{headerActions}</div>}
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(21rem,1fr)]">
        <div className="min-w-0">
          <ListingView listing={data} />
        </div>
        <aside className="space-y-3 lg:sticky lg:top-14">
          {data.compensation.budgetMinPaise !== null && (
            <div className="rounded-xl border border-border/90 bg-card px-4 py-3 text-xs text-muted-foreground">
              Offered budget:{" "}
              <span className="font-semibold text-foreground">
                {formatPaise(data.compensation.budgetMinPaise)}
                {data.compensation.budgetMaxPaise
                  ? ` – ${formatPaise(data.compensation.budgetMaxPaise)}`
                  : ""}
              </span>
            </div>
          )}
          {/* Applying waits for an admin-approved ID. */}
          {approved ? (
            <ApplyForm listing={data} />
          ) : (
            <ApprovalNotice kind="talent" />
          )}
        </aside>
      </div>

      {reporting && (
        <ReportDialog
          open
          onOpenChange={(open) => !open && setReporting(false)}
          targetType="LISTING"
          targetId={data.id}
          subject="this listing"
        />
      )}
    </div>
  );
}
