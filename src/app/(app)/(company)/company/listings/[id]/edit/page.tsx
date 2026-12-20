"use client";

/** Edit a draft or rejected listing in the 3-step editor. */
import type { Route } from "next";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ListingEditor } from "@/app/(app)/(company)/company/listings/[id]/edit/components/listing-editor";
import { PageHeaderActions, PageTitle } from "@/components/common/page-parts";
import { ListingDetailSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Eye } from "@/components/ui/icons";
import { QueryState } from "@/components/ui/query-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { useListing } from "@/services/listings";

export default function EditListingPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const rawStep = searchParams.get("step");
  const initialStep =
    rawStep === "basics" || rawStep === "requirements" || rawStep === "budget"
      ? rawStep
      : undefined;
  const listing = useListing(id);
  return (
    <QueryState query={listing} skeleton={<ListingDetailSkeleton />}>
      {(data) => {
        const editable = data.status === "DRAFT" || data.status === "REJECTED";
        const headerActions = (
          <>
            <Button size="sm" variant="ghost" asChild>
              <Link href={`/company/listings/${id}` as Route}>Overview</Link>
            </Button>
            {editable && (
              <Button size="sm" variant="outline" asChild>
                <Link href={`/company/listings/${id}/preview` as Route}>
                  <Eye className="h-3.5 w-3.5" aria-hidden />
                  Preview & submit
                </Link>
              </Button>
            )}
          </>
        );
        return (
          <div className="space-y-4">
            <PageHeaderActions>{headerActions}</PageHeaderActions>
            <PageTitle
              title={data.type === "COLLAB" ? "Brand Collab" : "Casting Call"}
              meta={<StatusBadge status={data.status} />}
              description="Changes save automatically."
              actions={
                <div className="flex gap-2 lg:hidden">{headerActions}</div>
              }
            />
            {data.status === "REJECTED" && data.rejectReason && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/5 px-3.5 py-3 text-xs sm:px-4 sm:text-sm"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
                  aria-hidden
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-semibold text-foreground">
                    Why it was not approved
                  </p>
                  <p className="break-words leading-relaxed text-muted-foreground">
                    {data.rejectReason}
                  </p>
                </div>
              </div>
            )}
            {editable ? (
              <ListingEditor listing={data} initialStep={initialStep} />
            ) : (
              <div className="rounded-lg border border-border bg-card p-4 text-sm">
                This listing can no longer be edited.{" "}
                <Link
                  href={`/company/listings/${id}` as Route}
                  className="underline"
                >
                  Back to overview
                </Link>
              </div>
            )}
          </div>
        );
      }}
    </QueryState>
  );
}
