"use client";

import Link from "next/link";
import { useState } from "react";
import { ApplicationDetailSkeleton } from "@/components/common/skeletons";
import { VerifiedTick } from "@/components/common/verified-tick";
import { Button } from "@/components/ui/button";
import { RightDrawer, RightDrawerContent } from "@/components/ui/drawer";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  MessageSquare,
  XCircle,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NameAvatar } from "@/components/ui/name-avatar";
import { ErrorPanel } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/api/errors";
import {
  formatDate,
  formatDateRange,
  formatDateTime,
  formatPaise,
  humanize,
  rupeesToPaise,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  useApplicationTimeline,
  useRequestNegotiation,
  useTalentApplication,
  useWithdrawApplication,
} from "@/services/talent-me";

export function ApplicationDetailContent({
  applicationId,
  onOpenListing,
}: {
  applicationId: string;
  onOpenListing?: (listingId: string) => void;
}) {
  const detail = useTalentApplication(applicationId);
  const timeline = useApplicationTimeline(applicationId);
  const withdraw = useWithdrawApplication(applicationId);
  const negotiate = useRequestNegotiation(applicationId);

  const [showNegForm, setShowNegForm] = useState(false);
  const [reqAmount, setReqAmount] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (detail.isLoading) return <ApplicationDetailSkeleton />;
  if (detail.error || !detail.data) {
    return <ErrorPanel error={detail.error} onRetry={() => detail.refetch()} />;
  }

  const app = detail.data;
  const active = app.status === "APPLIED" || app.status === "SHORTLISTED";
  const hasReviewed = Boolean(
    app.reviewedAt ||
      app.shortlistedAt ||
      app.selectedAt ||
      app.declinedAt ||
      app.status !== "APPLIED",
  );
  const hasShortlisted = Boolean(app.shortlistedAt || app.selectedAt);
  const hasFinal = Boolean(app.selectedAt || app.declinedAt || app.withdrawnAt);

  const steps: {
    key: string;
    label: string;
    date: string | null;
    state: "done" | "current" | "declined" | "pending";
  }[] = [
    {
      key: "sent",
      label: "Application sent",
      date: app.createdAt,
      state: "done",
    },
    {
      key: "reviewed",
      label: "Profile reviewed",
      date: app.reviewedAt ?? null,
      state: hasReviewed ? "done" : "current",
    },
    {
      key: "shortlisted",
      label: "Shortlisted",
      date: app.shortlistedAt,
      state: hasShortlisted
        ? "done"
        : hasReviewed && app.status === "APPLIED"
          ? "current"
          : "pending",
    },
    {
      key: "final",
      label:
        app.status === "DECLINED"
          ? "Not selected"
          : app.status === "WITHDRAWN"
            ? "Withdrawn"
            : "Final selection",
      date: app.selectedAt ?? app.declinedAt ?? app.withdrawnAt,
      state: app.selectedAt
        ? "done"
        : app.declinedAt || app.withdrawnAt
          ? "declined"
          : hasShortlisted
            ? "current"
            : "pending",
    },
  ];

  async function submitNegotiation(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const paise = rupeesToPaise(reqAmount);
    if (!paise || paise <= 0) {
      setFormError("Enter a valid rupee amount.");
      return;
    }
    try {
      await negotiate.mutateAsync({
        requestedPaise: paise,
        reason: reqReason.trim() || undefined,
      });
      setShowNegForm(false);
      setReqAmount("");
      setReqReason("");
    } catch (err) {
      setFormError(errorMessage(err));
    }
  }

  return (
    <div className="space-y-5">
      {/* Header summary */}
      <div className="rounded-xl border border-border bg-surface/60 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <NameAvatar name={app.listing.company.name} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Pill tone="brand">
                  {app.listing.type === "COLLAB"
                    ? "Brand Collab"
                    : "Casting Call"}
                </Pill>
                <StatusBadge status={app.status} />
              </div>
              <h2 className="mt-1 font-display text-lg font-bold leading-snug text-foreground">
                {app.listing.title}
              </h2>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <span>{app.listing.company.name}</span>
                {app.listing.company.verified && <VerifiedTick />}
                <span>·</span>
                <span>Applied {formatDate(app.createdAt)}</span>
              </p>
            </div>
          </div>

          {onOpenListing ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenListing(app.listing.id)}
            >
              Brief
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button variant="outline" size="sm" asChild>
              <Link href={`/home/listing/${app.listing.id}`}>
                Brief
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* 4-step Application Progress */}
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-semibold text-foreground">
          Application progress
        </h3>
        <ol className="mt-4 space-y-3">
          {steps.map((step, idx) => (
            <li key={step.key} className="flex items-start gap-3">
              <div className="relative flex flex-col items-center">
                {step.state === "done" ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                ) : step.state === "declined" ? (
                  <XCircle className="h-5 w-5 text-muted-foreground" />
                ) : step.state === "current" ? (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-brand bg-brand/10">
                    <span className="h-2 w-2 rounded-full bg-brand" />
                  </span>
                ) : (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full border border-border bg-muted/40">
                    <Clock className="h-3 w-3 text-muted-foreground" />
                  </span>
                )}
                {idx < steps.length - 1 && (
                  <span className="mt-1 h-4 w-px bg-border" aria-hidden />
                )}
              </div>
              <div className="flex-1 pt-0.5">
                <p
                  className={cn(
                    "text-sm font-medium",
                    step.state === "pending"
                      ? "text-muted-foreground"
                      : "text-foreground",
                  )}
                >
                  {step.label}
                </p>
                <p className="text-xs text-muted-foreground">
                  {step.date
                    ? formatDateTime(step.date)
                    : step.state === "current"
                      ? "In progress"
                      : "Pending"}
                </p>
              </div>
            </li>
          ))}
        </ol>
        {app.declineReason && (
          <p className="mt-3 rounded-lg border border-border bg-surface-raised p-3 text-xs text-muted-foreground">
            Note from company: {app.declineReason}
          </p>
        )}
      </div>

      {/* Your application card */}
      <div className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            Your application
          </h3>
          <Link
            href="/home/profile"
            className="text-xs font-medium text-brand hover:underline"
          >
            View profile →
          </Link>
        </div>

        <dl className="grid gap-3 rounded-lg border border-border/70 bg-surface-raised/50 p-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Quote</dt>
            <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
              {app.agreedPaise !== null
                ? `${formatPaise(app.agreedPaise)} (agreed)`
                : app.quotePaise !== null
                  ? formatPaise(app.quotePaise)
                  : "Flexible"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Available dates</dt>
            <dd className="mt-0.5 text-sm font-medium text-foreground">
              {formatDateRange(app.availableFrom, app.availableTo) ||
                "Flexible"}
            </dd>
          </div>
        </dl>

        {app.pitch && (
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              Your note
            </p>
            <p className="mt-1 whitespace-pre-line text-sm text-foreground">
              {app.pitch}
            </p>
          </div>
        )}
      </div>

      {/* Safe chat notice */}
      {!hasFinal && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
          <MessageSquare
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
            aria-hidden
          />
          <div>
            <p className="font-semibold text-foreground">
              The company can message you next
            </p>
            <p className="mt-0.5 text-muted-foreground">
              Keep all commercial discussions, rate updates, and deliverables in
              True Casting chat.
            </p>
          </div>
        </div>
      )}

      {/* Negotiations */}
      {(app.negotiations.length > 0 || active) && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              Quote negotiation
            </h3>
            {active && !showNegForm && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowNegForm(true)}
              >
                Request rate update
              </Button>
            )}
          </div>

          {app.negotiations.map((n) => (
            <div
              key={n.id}
              className="flex items-start justify-between gap-2 rounded-lg border border-border/70 bg-surface-raised/40 p-3 text-xs"
            >
              <div>
                <p className="font-semibold text-foreground tabular-nums">
                  {formatPaise(n.requestedPaise)}
                </p>
                {n.reason && (
                  <p className="mt-0.5 text-muted-foreground">{n.reason}</p>
                )}
              </div>
              <StatusBadge status={n.status} />
            </div>
          ))}

          {showNegForm && (
            <form onSubmit={submitNegotiation} className="space-y-2.5 pt-1">
              <div className="space-y-1">
                <Label htmlFor="neg-amt" required>
                  Requested amount (₹)
                </Label>
                <Input
                  id="neg-amt"
                  inputMode="numeric"
                  value={reqAmount}
                  onChange={(e) => setReqAmount(e.target.value)}
                  placeholder="e.g. 25000"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="neg-why">Reason (optional)</Label>
                <Textarea
                  id="neg-why"
                  rows={2}
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  placeholder="Usage rights, extra deliverables, travel..."
                />
              </div>
              {formError && (
                <p role="alert" className="text-xs text-destructive">
                  {formError}
                </p>
              )}
              <div className="flex gap-2">
                <Button type="submit" size="sm" loading={negotiate.isPending}>
                  Send request
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowNegForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Detailed timeline events */}
      {timeline.data && timeline.data.items.length > 0 && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-2">
          <h3 className="text-sm font-semibold text-foreground">
            Activity log
          </h3>
          <ul className="space-y-2 text-xs">
            {timeline.data.items.map((ev) => (
              <li
                key={ev.id}
                className="flex items-start justify-between gap-2 text-muted-foreground"
              >
                <span>
                  <span className="font-medium text-foreground">
                    {humanize(ev.toStatus)}
                  </span>
                  {ev.note ? ` · ${ev.note}` : ""}
                </span>
                <span className="shrink-0 tabular-nums">
                  {formatDate(ev.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Withdraw */}
      {active && (
        <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
          {!confirmWithdraw ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-destructive"
              onClick={() => setConfirmWithdraw(true)}
            >
              Withdraw application
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">
                Withdraw from this opportunity?
              </span>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                loading={withdraw.isPending}
                onClick={() => withdraw.mutate()}
              >
                Confirm withdraw
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmWithdraw(false)}
              >
                Cancel
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ApplicationDetailDrawer({
  applicationId,
  open,
  onOpenChange,
  onOpenListing,
}: {
  applicationId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenListing?: (listingId: string) => void;
}) {
  return (
    <RightDrawer open={open} onOpenChange={onOpenChange}>
      <RightDrawerContent title="Application details" brandLabel="TRUE CASTING">
        {applicationId ? (
          <ApplicationDetailContent
            applicationId={applicationId}
            onOpenListing={(listingId) => {
              onOpenChange(false);
              onOpenListing?.(listingId);
            }}
          />
        ) : null}
      </RightDrawerContent>
    </RightDrawer>
  );
}
