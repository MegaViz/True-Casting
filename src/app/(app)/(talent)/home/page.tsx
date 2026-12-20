"use client";

import Link from "next/link";
import { useState } from "react";
import { ApplicationDetailDrawer } from "@/app/(app)/(talent)/home/components/application-detail-drawer";
import { OpportunityCard } from "@/app/(app)/(talent)/home/components/opportunity-card";
import { OpportunityDrawer } from "@/app/(app)/(talent)/home/components/opportunity-drawer";
import { pendingCompletenessItems } from "@/app/(app)/(talent)/home/utils/talent-completeness";
import { FeedListSkeleton } from "@/components/common/skeletons";
import { SlateStatCard } from "@/components/common/slate-stat-card";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  FileText,
  MessageSquare,
  Sparkles,
} from "@/components/ui/icons";
import { NameAvatar } from "@/components/ui/name-avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatRelative, greeting, humanize } from "@/lib/format";
import { useThreads } from "@/services/chat";
import {
  useFeed,
  useFeedSummary,
  useMyApplications,
  useTalentMe,
  useTalentStats,
} from "@/services/talent-me";

function TopMatchRing({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 backdrop-blur-xs">
      <div className="relative h-24 w-24">
        <svg className="h-24 w-24 -rotate-90" viewBox="0 0 92 92" aria-hidden>
          <circle
            cx="46"
            cy="46"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="6"
          />
          <circle
            cx="46"
            cy="46"
            r={radius}
            fill="none"
            stroke="#D7263D"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-display text-2xl font-bold text-white tabular-nums">
            {clamped}%
          </span>
        </div>
      </div>
      <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/65">
        Top match today
      </span>
    </div>
  );
}

export default function TalentHomePage() {
  const me = useTalentMe();
  const stats = useTalentStats();
  const summary = useFeedSummary();
  const matches = useFeed("ALL", { sort: "match" });
  const applications = useMyApplications();
  const threads = useThreads();

  const [openListingId, setOpenListingId] = useState<string | null>(null);
  const [openApplicationId, setOpenApplicationId] = useState<string | null>(
    null,
  );

  const profile = me.data;
  const firstName = (profile?.stageName || profile?.displayName || "Talent")
    .split(" ")[0]
    ?.toUpperCase();

  const newMatches = summary.data?.newMatches ?? 0;
  const ringPercent =
    matches.items.length > 0 ? (summary.data?.topMatchPercent ?? null) : null;

  const pendingItems = profile ? pendingCompletenessItems(profile) : [];
  const shortlistedCount = applications.items.filter(
    (a) => a.status === "SHORTLISTED" || a.status === "SELECTED",
  ).length;
  const unreadMessages = threads.items.reduce(
    (sum, t) => sum + (t.unread ?? 0),
    0,
  );

  const views7d = stats.data?.profileViews7d ?? 0;
  const prev7d = stats.data?.profileViewsPrev7d ?? 0;
  const viewsDelta =
    prev7d > 0 ? Math.round(((views7d - prev7d) / prev7d) * 100) : null;

  const bestThree = matches.items.slice(0, 3);
  const recentApps = applications.items.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Dark Velvet Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-[#111114] p-6 text-white sm:p-8">
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-brand/20 blur-3xl"
          aria-hidden
        />
        <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="max-w-xl space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-light">
              {greeting().toUpperCase()}, {firstName}
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Your next role could start here.
            </h1>
            <p className="text-sm text-white/75">
              {newMatches > 0
                ? `${newMatches} ${newMatches === 1 ? "new opportunity matches" : "new opportunities match"} your profile.`
                : "Fresh brand collabs and casting calls tailored to your profile."}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                asChild
                className="bg-brand text-white hover:bg-brand-dark"
              >
                <Link href="/home/opportunities">
                  Explore matches
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              {profile && profile.kycStatus !== "APPROVED" && (
                <Link
                  href="/home/profile?section=kyc"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white/90 hover:bg-white/10"
                >
                  ID status: {humanize(profile.kycStatus)}
                </Link>
              )}
            </div>
          </div>

          {ringPercent !== null ? (
            <TopMatchRing percent={ringPercent} />
          ) : (
            <div className="flex flex-col items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 text-center backdrop-blur-xs">
              <span className="font-display text-lg font-semibold text-white">
                No matches yet
              </span>
              <span className="text-[11px] font-medium text-white/65">
                Top match appears as listings match you
              </span>
            </div>
          )}
        </div>
      </section>

      {/* 4 KPI Cards */}
      <section className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <SlateStatCard
          slate="SLATE 01"
          tag="STRENGTH"
          label="Profile strength"
          value={`${profile?.completeness ?? 0}%`}
          hint={
            pendingItems.length > 0
              ? `${pendingItems.length} item${pendingItems.length === 1 ? "" : "s"} to reach 100%`
              : "Profile ready for casting"
          }
          tone="brand"
          icon={<Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden />}
          meterRatio={(profile?.completeness ?? 0) / 100}
          href="/home/profile"
        />
        <SlateStatCard
          slate="SLATE 02"
          tag="PITCHES"
          label="Applications"
          value={applications.items.length}
          hint={
            shortlistedCount > 0
              ? `${shortlistedCount} shortlisted`
              : "Track pitch status"
          }
          tone="info"
          icon={<FileText className="h-3.5 w-3.5" aria-hidden />}
          meterRatio={
            applications.items.length > 0
              ? Math.max(0.2, shortlistedCount / applications.items.length)
              : 0
          }
          href="/home/applications"
        />
        <SlateStatCard
          slate="SLATE 03"
          tag="REACH"
          label="Profile views"
          value={views7d}
          hint={`last 7 days${
            viewsDelta !== null && viewsDelta !== 0
              ? ` · ${viewsDelta > 0 ? `+${viewsDelta}%` : `${viewsDelta}%`} vs prev`
              : ""
          }`}
          tone="warning"
          icon={<Eye className="h-3.5 w-3.5" aria-hidden />}
          href="/home/profile"
        />
        <SlateStatCard
          slate="SLATE 04"
          tag="INBOX"
          label="Messages"
          value={unreadMessages > 0 ? unreadMessages : threads.items.length}
          hint={
            unreadMessages > 0
              ? `${unreadMessages} unread message${unreadMessages === 1 ? "" : "s"}`
              : `${threads.items.length} active conversation${threads.items.length === 1 ? "" : "s"}`
          }
          tone="success"
          icon={<MessageSquare className="h-3.5 w-3.5" aria-hidden />}
          href="/home/chat"
        />
      </section>

      {/* Best matches (3 cards) */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">
              Best matches
            </h2>
            <p className="text-xs text-muted-foreground">
              Highest-fit brand collabs and casting calls for you right now.
            </p>
          </div>
          <Link
            href="/home/opportunities"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            View all opportunities
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        {matches.isLoading ? (
          <FeedListSkeleton count={3} />
        ) : bestThree.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            No live opportunities match right now.{" "}
            <Link
              href="/home/opportunities"
              className="font-medium text-brand hover:underline"
            >
              Browse the feed
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {bestThree.map((listing) => (
              <OpportunityCard
                key={listing.id}
                listing={listing}
                onSelect={(item) => setOpenListingId(item.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Keep things moving */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">
              Keep things moving
            </h2>
            <p className="text-xs text-muted-foreground">
              Recent applications and pending profile actions.
            </p>
          </div>
          <Link
            href="/home/applications"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            View all applications
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {recentApps.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() => setOpenApplicationId(app.id)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-raised/60"
            >
              <div className="flex min-w-0 items-center gap-3">
                <NameAvatar name={app.listing.companyName} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {app.listing.title}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {app.listing.companyName} · Applied{" "}
                    {formatRelative(app.createdAt)}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatusBadge status={app.status} />
                <ArrowRight
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden
                />
              </div>
            </button>
          ))}

          {pendingItems.slice(0, 2).map((item) => (
            <Link
              key={item.key}
              href={`/home/profile?section=${item.section}`}
              className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-surface-raised/60"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {item.label}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.hint || "Boost your match score"} · +{item.points}%
                    profile strength
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-brand">
                Complete →
              </span>
            </Link>
          ))}

          {recentApps.length === 0 && pendingItems.length === 0 && (
            <div className="p-6 text-center text-sm text-muted-foreground">
              You&apos;re all caught up!{" "}
              <Link
                href="/home/opportunities"
                className="font-medium text-brand hover:underline"
              >
                Explore open opportunities
              </Link>
            </div>
          )}
        </div>
      </section>

      <OpportunityDrawer
        listingId={openListingId}
        open={Boolean(openListingId)}
        onOpenChange={(open) => {
          if (!open) setOpenListingId(null);
        }}
        onOpenApplication={(appId) => {
          setOpenListingId(null);
          setOpenApplicationId(appId);
        }}
      />

      <ApplicationDetailDrawer
        applicationId={openApplicationId}
        open={Boolean(openApplicationId)}
        onOpenChange={(open) => {
          if (!open) setOpenApplicationId(null);
        }}
        onOpenListing={(listingId) => {
          setOpenApplicationId(null);
          setOpenListingId(listingId);
        }}
      />
    </div>
  );
}
