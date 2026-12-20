"use client";

/**
 * Listing overview: 5-column clickable funnel strip + 2-column workspace
 * with ListingView on left and sticky Manage / Share / Actions rail on right.
 */
import type { Route } from "next";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { FeatureListingDialog } from "@/app/(app)/(company)/company/components/feature-listing-dialog";
import { ListingView } from "@/components/common/listing-view";
import {
  PageHeaderActions,
  PageTitle,
  Section,
  StatCard,
} from "@/components/common/page-parts";
import { ListingDetailSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Lock,
  Pencil,
  Sparkles,
  Users,
} from "@/components/ui/icons";
import { QueryState } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/format";
import { showSuccessToast } from "@/lib/toast/toast-api";
import { useMe } from "@/services/account";
import { useApplicants } from "@/services/applications";
import { useAppConfig } from "@/services/catalog";
import {
  useCloseListing,
  useCompleteListing,
  useListing,
  useReviseListing,
} from "@/services/listings";

export default function ListingOverviewPage() {
  const { id } = useParams<{ id: string }>();
  const listing = useListing(id);
  const applicants = useApplicants(id, {});
  const close = useCloseListing(id);
  const complete = useCompleteListing(id);
  const appConfig = useAppConfig();
  const owner = useMe().data?.companyRole !== "MEMBER";
  const [confirm, setConfirm] = useState<"close" | "complete" | null>(null);
  const [featuring, setFeaturing] = useState(false);
  const [revising, setRevising] = useState(false);
  const revise = useReviseListing(id);
  const router = useRouter();

  return (
    <QueryState query={listing} skeleton={<ListingDetailSkeleton />}>
      {(data) => {
        const counts = applicants.firstPage?.counts;
        const shareUrl =
          typeof window !== "undefined"
            ? `${window.location.origin}/l/${data.slug}`
            : `/l/${data.slug}`;
        const editable = data.status === "DRAFT" || data.status === "REJECTED";
        const featureEnabled =
          owner && appConfig.data?.featureFlags.featuredListings !== false;
        const primaryActions = (
          <>
            {editable && (
              <Button size="sm" asChild>
                <Link href={`/company/listings/${id}/edit` as Route}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                  {data.status === "REJECTED"
                    ? "Edit and resubmit"
                    : "Continue editing"}
                </Link>
              </Button>
            )}
            {data.status !== "DRAFT" && (
              <Button size="sm" variant="outline" asChild>
                <Link href={`/company/listings/${id}/applicants` as Route}>
                  <Users className="h-3.5 w-3.5" aria-hidden />
                  Applicants
                </Link>
              </Button>
            )}
          </>
        );

        return (
          <div className="space-y-4">
            <PageHeaderActions>{primaryActions}</PageHeaderActions>

            <PageTitle
              title={data.title || "Untitled listing"}
              meta={
                data.previouslyPublished && data.status === "DRAFT" ? (
                  <Pill tone="warning">Editing, not visible</Pill>
                ) : (
                  <StatusBadge status={data.status} />
                )
              }
              description={`${data.type === "COLLAB" ? "Brand Collab" : "Casting Call"} · apply by ${formatDate(data.applyBy)}`}
              actions={
                <div className="flex flex-wrap items-center gap-2 lg:hidden">
                  {primaryActions}
                </div>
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
                    This listing was not approved
                  </p>
                  <p className="break-words leading-relaxed text-muted-foreground">
                    {data.rejectReason}
                  </p>
                </div>
              </div>
            )}
            {data.status === "UNDER_REVIEW" && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50/80 px-3.5 py-3 text-xs text-amber-950 sm:px-4 sm:text-sm dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100"
              >
                <Clock
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden
                />
                <p className="min-w-0 flex-1 break-words leading-relaxed">
                  {data.previouslyPublished
                    ? "Our team is reviewing your changes. The post comes back online once approved; applicants and chats stay."
                    : "Our team is reviewing this listing. It goes live once approved."}
                </p>
              </div>
            )}
            {owner &&
              data.status === "LIVE" &&
              data.promotionChoice &&
              !data.featured.isFeatured &&
              !data.boosted?.isBoosted && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/40 bg-brand/5 px-4 py-3 text-sm">
                  <span>
                    Your post is live. Complete payment to feature it.
                  </span>
                  <Button size="sm" onClick={() => setFeaturing(true)}>
                    Complete payment
                  </Button>
                </div>
              )}

            <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
              {(
                [
                  ["APPLIED", "Applied", "info"],
                  ["SHORTLISTED", "Shortlisted", "brand"],
                  ["SELECTED", "Selected", "success"],
                  ["DECLINED", "Declined", undefined],
                  ["WITHDRAWN", "Withdrawn", undefined],
                ] as const
              ).map(([status, label, tone]) => (
                <StatCard
                  key={status}
                  label={label}
                  value={counts ? counts[status] : "—"}
                  tone={counts && counts[status] > 0 ? tone : undefined}
                  loading={applicants.isLoading}
                  href={
                    data.status !== "DRAFT"
                      ? `/company/listings/${id}/applicants?status=${status}`
                      : undefined
                  }
                />
              ))}
            </div>

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_21rem]">
              <div className="min-w-0">
                <ListingView listing={data} />
              </div>

              <aside className="space-y-4 lg:sticky lg:top-14">
                <Section title="Manage listing">
                  <div className="flex flex-col gap-2">
                    {editable && (
                      <Button size="sm" className="justify-start" asChild>
                        <Link href={`/company/listings/${id}/edit` as Route}>
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                          {data.status === "REJECTED"
                            ? "Edit and resubmit"
                            : "Continue editing"}
                        </Link>
                      </Button>
                    )}
                    {data.status !== "DRAFT" && (
                      <Button size="sm" className="justify-start" asChild>
                        <Link
                          href={`/company/listings/${id}/applicants` as Route}
                        >
                          <Users className="h-3.5 w-3.5" aria-hidden />
                          Review all applicants
                        </Link>
                      </Button>
                    )}
                    {data.status === "LIVE" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="justify-start"
                        onClick={() => setRevising(true)}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden />
                        Edit live post
                      </Button>
                    )}
                    {data.status === "LIVE" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="justify-start"
                        disabled={!featureEnabled || data.featured.isFeatured}
                        onClick={() => setFeaturing(true)}
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden />
                        {data.featured.isFeatured
                          ? `Featured until ${formatDate(data.featured.until)}`
                          : data.boosted?.isBoosted
                            ? `Top of search until ${formatDate(data.boosted.until)}`
                            : "Promote listing"}
                      </Button>
                    )}
                    {data.status === "LIVE" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="justify-start"
                        onClick={() => setConfirm("close")}
                      >
                        <Lock className="h-3.5 w-3.5" aria-hidden />
                        Close applications
                      </Button>
                    )}
                    {(data.status === "LIVE" || data.status === "CLOSED") && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="justify-start"
                        onClick={() => setConfirm("complete")}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                        Mark completed
                      </Button>
                    )}
                    {editable && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="justify-start"
                        asChild
                      >
                        <Link href={`/company/listings/${id}/preview` as Route}>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                          Preview & submit
                        </Link>
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="justify-start"
                      asChild
                    >
                      <Link href="/company/listings">All listings</Link>
                    </Button>
                  </div>
                </Section>

                {data.status === "LIVE" && (
                  <Section
                    title="Share & public preview"
                    description="Anyone with the link sees a preview and can open it in the app."
                  >
                    <div className="space-y-2.5">
                      <code className="block truncate rounded-md border border-border bg-surface-raised px-2.5 py-1.5 text-xs">
                        {shareUrl}
                      </code>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            navigator.clipboard
                              ?.writeText(shareUrl)
                              .then(() => showSuccessToast("Link copied"))
                              .catch(() => {})
                          }
                        >
                          <Copy className="h-3.5 w-3.5" /> Copy link
                        </Button>
                        <Button size="sm" variant="outline" asChild>
                          <a
                            href={`/l/${data.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Preview
                          </a>
                        </Button>
                      </div>
                    </div>
                  </Section>
                )}
              </aside>
            </div>

            <ConfirmDialog
              open={confirm !== null}
              onOpenChange={(open) => !open && setConfirm(null)}
              title={
                confirm === "close"
                  ? "Close applications?"
                  : "Mark as completed?"
              }
              description={
                confirm === "close"
                  ? "Talent can no longer apply. Existing applicants and chats stay available."
                  : "Use this once the work is done. The listing stops accepting applications."
              }
              confirmLabel={confirm === "close" ? "Close" : "Mark completed"}
              loading={close.isPending || complete.isPending}
              onConfirm={async () => {
                if (confirm === "close") await close.mutateAsync();
                else await complete.mutateAsync();
                setConfirm(null);
              }}
            />
            <FeatureListingDialog
              listingId={id}
              open={featuring}
              onOpenChange={setFeaturing}
              initialCode={data.promotionChoice}
            />
            <ConfirmDialog
              open={revising}
              onOpenChange={setRevising}
              title="Edit this live post?"
              description="Editing takes this post offline until our team approves the changes. Your applicants and chats stay."
              confirmLabel="Edit post"
              loading={revise.isPending}
              onConfirm={async () => {
                await revise.mutateAsync();
                setRevising(false);
                router.push(`/company/listings/${id}/edit` as Route);
              }}
            />
          </div>
        );
      }}
    </QueryState>
  );
}
