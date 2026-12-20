"use client";

/**
 * Preview exactly as talent will see it: 2-column layout with ListingView on
 * left and sticky submission checklist + submit panel on right.
 */
import type { Route } from "next";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ListingView } from "@/components/common/listing-view";
import {
  PageHeaderActions,
  PageTitle,
  Section,
} from "@/components/common/page-parts";
import { ListingDetailSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { AlertTriangle, CheckCircle2, Pencil } from "@/components/ui/icons";
import { Label } from "@/components/ui/label";
import { QueryState } from "@/components/ui/query-state";
import { humanize } from "@/lib/format";
import { useListingPreview, useSubmitListing } from "@/services/listings";

export default function ListingPreviewPage() {
  const { id } = useParams<{ id: string }>();
  const preview = useListingPreview(id);
  const submit = useSubmitListing(id);
  const [asci, setAsci] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (submitted)
    return (
      <EmptyState
        illustration="projects"
        title="Your post is on its way."
        description="It goes live once approved. We'll notify you when the review is complete."
        action={
          <Button asChild>
            <Link href="/company/listings">View My Posts</Link>
          </Button>
        }
      />
    );

  return (
    <QueryState query={preview} skeleton={<ListingDetailSkeleton />}>
      {(data) => {
        const problems = Object.entries(data.problems);
        const submittable =
          problems.length === 0 &&
          (data.status === "DRAFT" || data.status === "REJECTED") &&
          (data.type !== "COLLAB" || asci);
        const onSubmit = async () => {
          await submit.mutateAsync();
          setSubmitted(true);
        };
        const headerActions = (
          <>
            <Button size="sm" variant="outline" asChild>
              <Link href={`/company/listings/${id}/edit` as Route}>
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                Back to editing
              </Link>
            </Button>
            <Button
              size="sm"
              disabled={!submittable}
              loading={submit.isPending}
              onClick={onSubmit}
            >
              Submit for review
            </Button>
          </>
        );
        return (
          <div className="space-y-4">
            <PageHeaderActions>{headerActions}</PageHeaderActions>
            <PageTitle
              title="Preview"
              description="This is how talent will see your listing."
              actions={
                <div className="flex gap-2 lg:hidden">{headerActions}</div>
              }
            />
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_21rem]">
              <div className="min-w-0">
                <ListingView listing={data} />
              </div>
              <aside className="space-y-4 lg:sticky lg:top-14">
                <Section title="Submission readiness">
                  {problems.length > 0 ? (
                    <div
                      role="alert"
                      className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
                    >
                      <p className="flex items-center gap-2 font-medium">
                        <AlertTriangle
                          className="h-4 w-4 shrink-0"
                          aria-hidden
                        />
                        Fix these before submitting
                      </p>
                      <ul className="list-disc space-y-1 pl-5 text-xs">
                        {problems.map(([field, message]) => (
                          <li key={field}>
                            <span className="sr-only">{humanize(field)}: </span>
                            {message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2 rounded-md border border-emerald-300/80 bg-emerald-50/70 p-3 text-xs text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/30 dark:text-emerald-200">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden
                      />
                      <p>All required fields and disclosures are complete.</p>
                    </div>
                  )}
                  {data.type === "COLLAB" && (
                    <div className="mt-3 flex items-start gap-2 text-sm">
                      <Checkbox
                        id="asci"
                        checked={asci}
                        onCheckedChange={(v) => setAsci(v === true)}
                      />
                      <Label
                        htmlFor="asci"
                        className="font-normal leading-snug"
                      >
                        I confirm this brief follows ASCI disclosure guidelines.
                      </Label>
                    </div>
                  )}
                  <div className="mt-3 flex flex-col gap-2">
                    <Button
                      disabled={!submittable}
                      loading={submit.isPending}
                      onClick={onSubmit}
                    >
                      Submit for review
                    </Button>
                    <Button variant="outline" asChild>
                      <Link href={`/company/listings/${id}/edit` as Route}>
                        Back to editing
                      </Link>
                    </Button>
                  </div>
                </Section>
              </aside>
            </div>
          </div>
        );
      }}
    </QueryState>
  );
}
