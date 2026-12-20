"use client";

/** Listing review: approve, reject (reason), remove a live listing, feature (Admin). */
import type { Route } from "next";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useId, useState } from "react";
import {
  RequirePermission,
  useAdminPermissions,
} from "@/app/(app)/(admin)/admin/components/admin-context";
import { ListingView } from "@/components/common/listing-view";
import {
  DefinitionList,
  PageHeaderActions,
  PageTitle,
  Section,
} from "@/components/common/page-parts";
import { ListingDetailSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ArrowLeft, Check, Sparkles, Trash2, X } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryState } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { formatDateTime } from "@/lib/format";
import { useAdminListing, useListingModeration } from "@/services/admin";
import { useListingPerformance } from "@/services/platform";

type Action = "approve" | "reject" | "remove" | "feature";

export default function AdminListingPage() {
  const { id } = useParams<{ id: string }>();
  const fieldId = useId();
  const listing = useAdminListing(id);
  const performance = useListingPerformance(id);
  const moderate = useListingModeration(id);
  const { can } = useAdminPermissions();
  const [action, setAction] = useState<Action | null>(null);
  const [days, setDays] = useState(7);

  return (
    <RequirePermission permission="listings.moderate">
      <QueryState query={listing} skeleton={<ListingDetailSkeleton />}>
        {(data) => {
          const headerActions = (
            <>
              <Button size="sm" variant="ghost" asChild>
                <Link href={"/admin/listings" as Route}>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                  Back to queue
                </Link>
              </Button>
              {data.status === "UNDER_REVIEW" && (
                <>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setAction("reject")}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    variant="success"
                    onClick={() => setAction("approve")}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden />
                    Approve
                  </Button>
                </>
              )}
              {(data.status === "LIVE" ||
                data.status === "CLOSED" ||
                data.status === "UNDER_REVIEW") && (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setAction("remove")}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  Remove
                </Button>
              )}
              {data.status === "LIVE" && can("listings.feature") && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAction("feature")}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden />
                  Feature
                </Button>
              )}
            </>
          );
          return (
            <div className="space-y-4">
              <PageHeaderActions>{headerActions}</PageHeaderActions>
              <PageTitle
                title={data.title || "Untitled listing"}
                meta={
                  <span className="flex gap-1.5">
                    <StatusBadge status={data.status} />
                    {data.previouslyPublished && data.status !== "LIVE" && (
                      <Pill tone="info">Previously live</Pill>
                    )}
                  </span>
                }
                actions={
                  <div className="flex flex-wrap justify-end gap-2 lg:hidden">
                    {headerActions}
                  </div>
                }
              />
              <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_21rem]">
                <div className="min-w-0">
                  <ListingView listing={data} />
                </div>
                <aside className="space-y-4 lg:sticky lg:top-14">
                  <Section title="Company & review">
                    <DefinitionList
                      className="sm:grid-cols-1"
                      items={[
                        { label: "Name", value: data.company.name },
                        {
                          label: "Verified",
                          value: data.company.verified
                            ? "Yes"
                            : "No (Casting Calls need a verified company)",
                        },
                        {
                          label: "Submitted",
                          value: formatDateTime(data.submittedAt ?? null),
                        },
                        {
                          label: "Previous rejection",
                          value: data.rejectReason ?? "—",
                        },
                      ]}
                    />
                  </Section>
                  {performance.data && (
                    <Section title="Performance">
                      <DefinitionList
                        className="grid-cols-2"
                        items={[
                          {
                            label: "Views by talent",
                            value: performance.data.views,
                          },
                          {
                            label: "Applications",
                            value: performance.data.applications,
                          },
                          {
                            label: "Opened by company",
                            value: performance.data.opened,
                          },
                          {
                            label: "Shortlisted",
                            value: performance.data.shortlisted,
                          },
                          {
                            label: "Selected",
                            value: performance.data.selected,
                          },
                          {
                            label: "Declined",
                            value: performance.data.declined,
                          },
                          {
                            label: "Withdrawn",
                            value: performance.data.withdrawn,
                          },
                          {
                            label: "Audition videos",
                            value: performance.data.auditions,
                          },
                          {
                            label: "Chats unlocked",
                            value: performance.data.unlocks,
                          },
                          {
                            label: "Invitations (accepted)",
                            value: `${performance.data.invitations} (${performance.data.invitations_accepted})`,
                          },
                        ]}
                      />
                    </Section>
                  )}
                </aside>
              </div>
              <ConfirmDialog
                open={action !== null}
                onOpenChange={(open) => !open && setAction(null)}
                title={
                  action === "approve"
                    ? "Approve and publish listing?"
                    : action === "reject"
                      ? "Reject this listing?"
                      : action === "remove"
                        ? "Remove this listing?"
                        : "Feature this listing for free?"
                }
                description={
                  action === "approve"
                    ? `Publish “${data.title || "Untitled listing"}” immediately.`
                    : action === "feature"
                      ? "A complimentary featured placement; recorded in the audit log."
                      : `The company (${data.company.name}) will see the reason.`
                }
                details={
                  action === "approve" ? (
                    <div className="space-y-1">
                      <p className="font-medium">
                        Ready to publish “{data.title || "Untitled listing"}”
                      </p>
                      <p className="text-xs opacity-90">
                        This listing will go live immediately and matching
                        talent will be notified.
                      </p>
                    </div>
                  ) : action === "reject" ? (
                    <div className="space-y-1">
                      <p className="font-medium">
                        Rejecting “{data.title || "Untitled listing"}”
                      </p>
                      <p className="text-xs opacity-90">
                        The company can edit the listing using your feedback and
                        resubmit it for review.
                      </p>
                    </div>
                  ) : action === "remove" ? (
                    <div className="space-y-1">
                      <p className="font-medium">
                        Removing “{data.title || "Untitled listing"}”
                      </p>
                      <p className="text-xs opacity-90">
                        The listing will be taken down immediately and hidden
                        from all talent feeds.
                      </p>
                    </div>
                  ) : undefined
                }
                tone={
                  action === "approve"
                    ? "success"
                    : action === "feature"
                      ? "default"
                      : "destructive"
                }
                confirmVariant={
                  action === "approve"
                    ? "success"
                    : action === "reject" || action === "remove"
                      ? "destructive"
                      : "default"
                }
                confirmIcon={
                  action === "approve" ? (
                    <Check className="h-4 w-4" aria-hidden />
                  ) : action === "reject" ? (
                    <X className="h-4 w-4" aria-hidden />
                  ) : action === "remove" ? (
                    <Trash2 className="h-4 w-4" aria-hidden />
                  ) : (
                    <Sparkles className="h-4 w-4" aria-hidden />
                  )
                }
                confirmLabel={
                  action === "approve"
                    ? "Approve"
                    : action === "feature"
                      ? "Feature"
                      : action === "remove"
                        ? "Remove"
                        : "Reject"
                }
                destructive={action === "reject" || action === "remove"}
                reason={
                  action === "reject" || action === "remove"
                    ? { label: "Reason shown to the company" }
                    : undefined
                }
                loading={moderate.isPending}
                onConfirm={async (reason) => {
                  if (!action) return;
                  await moderate.mutateAsync({ action, reason, days });
                  setAction(null);
                  listing.refetch();
                }}
              >
                {action === "feature" && (
                  <div className="max-w-32 space-y-1.5">
                    <Label htmlFor={`${fieldId}-days`}>Days</Label>
                    <Input
                      id={`${fieldId}-days`}
                      type="number"
                      min={1}
                      max={90}
                      value={days}
                      onChange={(e) =>
                        setDays(
                          Math.min(
                            90,
                            Math.max(1, Number(e.target.value) || 1),
                          ),
                        )
                      }
                    />
                  </div>
                )}
              </ConfirmDialog>
            </div>
          );
        }}
      </QueryState>
    </RequirePermission>
  );
}
