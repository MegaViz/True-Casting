"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApplyForm } from "@/app/(app)/(talent)/home/components/apply-form";
import {
  closesInLabel,
  listingPayLabel,
} from "@/app/(app)/(talent)/home/components/opportunity-card";
import { ApprovalNotice } from "@/components/common/approval-notice";
import { ReportDialog } from "@/components/common/report-dialog";
import { ListingDetailSkeleton } from "@/components/common/skeletons";
import { VerifiedTick } from "@/components/common/verified-tick";
import { Button } from "@/components/ui/button";
import { RightDrawer, RightDrawerContent } from "@/components/ui/drawer";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CalendarIcon,
  Flag,
  MapPin,
} from "@/components/ui/icons";
import { MediaGallery } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { ErrorPanel } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { followerRange } from "@/lib/follower-range";
import {
  formatDate,
  formatDateRange,
  formatPaise,
  humanize,
} from "@/lib/format";
import { catalogLookups, useCatalog } from "@/services/catalog";
import {
  useListingDetail,
  useTalentMe,
  useToggleSaveListing,
} from "@/services/talent-me";

export function OpportunityDrawer({
  listingId,
  open,
  onOpenChange,
  onOpenApplication,
}: {
  listingId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenApplication?: (applicationId: string) => void;
}) {
  const router = useRouter();
  const detail = useListingDetail(open && listingId ? listingId : undefined);
  const me = useTalentMe(open);
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const toggleSave = useToggleSaveListing();
  const [mode, setMode] = useState<"detail" | "apply">("detail");
  const [reporting, setReporting] = useState(false);

  const data = detail.data;
  const saved = Boolean(data?.isSaved);
  const approved = !me.data || me.data.kycStatus === "APPROVED";
  const existing = data?.myApplication[0] ?? null;

  function handleClose(nextOpen: boolean) {
    if (!nextOpen) setMode("detail");
    onOpenChange(nextOpen);
  }

  const closes = data ? closesInLabel(data.applyBy) : null;
  const locationText = data
    ? data.isRemote
      ? "Remote"
      : data.cityIds.map((id) => look.city(id)).join(", ") || "All India"
    : "";

  const deliverableSummary = data
    ? data.type === "CASTING"
      ? `${data.roles.length || 1} ${data.roles.length === 1 ? "role" : "roles"}`
      : data.deliverables.length > 0
        ? data.deliverables
            .slice(0, 2)
            .map((d) => `${d.count}× ${humanize(d.kind)}`)
            .join(", ")
        : "Per brief"
    : "";

  return (
    <RightDrawer open={open} onOpenChange={handleClose}>
      <RightDrawerContent
        title={data?.title || "Opportunity details"}
        brandLabel="TRUE CASTING"
        onBack={mode === "apply" ? () => setMode("detail") : undefined}
        backLabel={mode === "apply" ? "Back to brief" : "Back"}
        topRight={
          data ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Report listing"
              onClick={() => setReporting(true)}
            >
              <Flag className="h-3.5 w-3.5 text-muted-foreground" />
            </Button>
          ) : null
        }
        footer={
          data && mode === "detail" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-nowrap">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Estimated pay
                </p>
                <p className="break-words text-base font-bold text-foreground tabular-nums">
                  {listingPayLabel(data)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={toggleSave.isPending}
                  onClick={() =>
                    toggleSave.mutate({ listingId: data.id, save: !saved })
                  }
                >
                  {saved ? (
                    <>
                      <BookmarkCheck className="h-4 w-4 text-brand" />
                      Saved
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" />
                      Save
                    </>
                  )}
                </Button>
                {existing ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      handleClose(false);
                      if (onOpenApplication) {
                        onOpenApplication(existing.id);
                      } else {
                        router.push(`/home/applications/${existing.id}`);
                      }
                    }}
                  >
                    View application
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setMode("apply")}
                  >
                    Apply now
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          ) : undefined
        }
      >
        {detail.isLoading ? (
          <ListingDetailSkeleton />
        ) : detail.error || !data ? (
          <ErrorPanel error={detail.error} onRetry={() => detail.refetch()} />
        ) : mode === "apply" ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-surface-raised/50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-brand">
                {data.type === "COLLAB" ? "Brand Collab" : "Casting Call"}
              </p>
              <h3 className="mt-0.5 font-display text-base font-semibold text-foreground">
                {data.title}
              </h3>
              <p className="text-xs text-muted-foreground">
                {data.company.name} · {listingPayLabel(data)}
              </p>
            </div>
            {approved ? (
              <ApplyForm
                listing={data}
                onViewApplication={(appId) => {
                  handleClose(false);
                  if (onOpenApplication) {
                    onOpenApplication(appId);
                  } else {
                    router.push(`/home/applications/${appId}`);
                  }
                }}
                onSubmitted={(appId) => {
                  handleClose(false);
                  if (onOpenApplication) {
                    onOpenApplication(appId);
                  } else {
                    router.push(`/home/applications/${appId}`);
                  }
                }}
              />
            ) : (
              <ApprovalNotice kind="talent" />
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {/* Badges */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Pill tone="brand">
                {data.type === "COLLAB" ? "Brand Collab" : "Casting Call"}
              </Pill>
              {data.categoryCodes.slice(0, 2).map((code) => (
                <Pill key={code}>{look.category(code)}</Pill>
              ))}
              {data.languageCodes.slice(0, 2).map((code) => (
                <Pill key={code} tone="info">
                  {look.language(code)}
                </Pill>
              ))}
              {closes && <Pill tone="warning">{closes}</Pill>}
            </div>

            {/* Header */}
            <div className="flex items-start gap-3">
              <NameAvatar name={data.company.name} size="md" />
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="font-display text-xl font-bold leading-tight text-foreground">
                  {data.title || "Untitled opportunity"}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {data.company.name}
                  </span>
                  {data.company.verified && <VerifiedTick />}
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" aria-hidden />
                    {locationText}
                  </span>
                </div>
              </div>
            </div>

            {existing && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-foreground">
                  You applied on {formatDate(existing.createdAt)}
                </span>
                <StatusBadge status={existing.status} />
              </div>
            )}

            {/* 3-column summary metric bar */}
            <div className="grid grid-cols-2 divide-border rounded-xl sm:grid-cols-3 sm:divide-x border border-border bg-surface-raised/50">
              <div className="col-span-2 border-b border-border p-3 sm:col-span-1 sm:border-b-0">
                <p className="text-[11px] text-muted-foreground">Budget</p>
                <p className="mt-0.5 break-words text-sm font-semibold text-foreground tabular-nums">
                  {listingPayLabel(data)}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-muted-foreground">Your match</p>
                <p className="mt-0.5 text-sm font-semibold text-brand tabular-nums">
                  {typeof data.matchPercent === "number"
                    ? `${data.matchPercent}%`
                    : "Matched"}
                </p>
              </div>
              <div className="p-3">
                <p className="text-[11px] text-muted-foreground">
                  {data.type === "CASTING" ? "Roles" : "Deliverables"}
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                  {deliverableSummary}
                </p>
              </div>
            </div>

            {/* About */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">About</h3>
                <Link
                  href={`/home/listing/${data.id}`}
                  className="inline-flex min-h-11 items-center text-xs font-medium text-brand hover:underline sm:min-h-0"
                >
                  Open full page
                </Link>
              </div>
              <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {data.description || "No brief description provided."}
              </p>
            </div>

            {/* Who they're looking for */}
            <div className="space-y-2 rounded-xl border border-border bg-surface/60 p-4">
              <h3 className="text-sm font-semibold text-foreground">
                Who they&apos;re looking for
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {data.platforms.map((p) => (
                  <Pill key={p}>{humanize(p)}</Pill>
                ))}
                {data.requirements.nicheCodes.map((code) => (
                  <Pill key={code}>{look.niche(code)}</Pill>
                ))}
                {data.requirements.genderPref.length > 0 && (
                  <Pill>
                    {data.requirements.genderPref.map(humanize).join(", ")}
                  </Pill>
                )}
                {(data.requirements.ageMin !== null ||
                  data.requirements.ageMax !== null) && (
                  <Pill>
                    Ages {data.requirements.ageMin ?? 18}–
                    {data.requirements.ageMax ?? 60}
                  </Pill>
                )}
                {(data.requirements.followerMin !== null ||
                  data.requirements.followerMax !== null) && (
                  <Pill>
                    {followerRange(
                      data.requirements.followerMin,
                      data.requirements.followerMax,
                    )}
                  </Pill>
                )}
              </div>
            </div>

            {/* Deliverables or Casting Roles */}
            {data.deliverables.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Deliverables
                </h3>
                <ul className="space-y-1.5">
                  {data.deliverables.map((d, idx) => (
                    <li
                      key={`${d.kind}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-border/80 bg-card px-3 py-2 text-sm"
                    >
                      <span className="font-medium text-foreground">
                        {humanize(d.kind)}
                      </span>
                      <span className="text-xs font-semibold text-muted-foreground">
                        × {d.count}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data.roles.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-foreground">Roles</h3>
                <div className="space-y-2">
                  {data.roles.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-lg border border-border/80 bg-card p-3 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">
                          {r.title}
                        </span>
                        {r.payPaise !== null && (
                          <span className="text-xs font-semibold text-brand tabular-nums">
                            {formatPaise(r.payPaise)}
                            {r.payUnit === "DAY" ? " / day" : ""}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {[
                          r.gender ? humanize(r.gender) : "Any gender",
                          r.ageMin || r.ageMax
                            ? `Ages ${r.ageMin ?? 18}–${r.ageMax ?? 60}`
                            : null,
                          `${r.openings} opening${r.openings === 1 ? "" : "s"}`,
                          r.auditionRequired ? "Self-tape required" : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {r.description && (
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {r.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Timeline */}
            <div className="space-y-2 rounded-xl border border-border bg-surface/60 p-4">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <CalendarIcon className="h-4 w-4 text-brand" aria-hidden />
                Timeline
              </h3>
              <dl className="grid gap-2 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Apply by</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {formatDate(data.applyBy)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">
                    {data.type === "CASTING"
                      ? "Shoot schedule"
                      : "Campaign dates"}
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {formatDateRange(data.shoot.start, data.shoot.end) ||
                      "Flexible / TBD"}
                  </dd>
                </div>
              </dl>
            </div>

            {data.referenceMedia.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-foreground">
                  References
                </h3>
                <MediaGallery items={data.referenceMedia} />
              </div>
            )}
          </div>
        )}
      </RightDrawerContent>

      {reporting && data && (
        <ReportDialog
          open
          onOpenChange={(v) => !v && setReporting(false)}
          targetType="LISTING"
          targetId={data.id}
          subject="this listing"
        />
      )}
    </RightDrawer>
  );
}
