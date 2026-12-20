"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CampaignCard } from "@/app/(app)/(company)/company/components/campaign-card";
import { RecentActivity } from "@/app/(app)/(company)/company/components/dashboard-sections";

const CreateCampaignDrawer = dynamic(
  () =>
    import(
      "@/app/(app)/(company)/company/components/create-campaign-drawer"
    ).then((mod) => mod.CreateCampaignDrawer),
  { ssr: false },
);

const CampaignDetailDrawer = dynamic(
  () =>
    import(
      "@/app/(app)/(company)/company/components/campaign-detail-drawer"
    ).then((mod) => mod.CampaignDetailDrawer),
  { ssr: false },
);

const TalentProfileDrawer = dynamic(
  () =>
    import(
      "@/app/(app)/(company)/company/components/talent-profile-drawer"
    ).then((mod) => mod.TalentProfileDrawer),
  { ssr: false },
);

import { VerifiedTick } from "@/components/common/verified-tick";
import { Button } from "@/components/ui/button";
import { ArrowRight, Plus, Sparkles } from "@/components/ui/icons";
import { MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { formatCount, greeting } from "@/lib/format";
import { useMe } from "@/services/account";
import { catalogLookups, useCatalog } from "@/services/catalog";
import { useCompany, useCompanyDashboard } from "@/services/company";
import { useTalentSearch } from "@/services/talent";

export default function CompanyOverviewPage() {
  const me = useMe();
  const company = useCompany();
  const dashboard = useCompanyDashboard();
  const talent = useTalentSearch({});
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);

  const [creating, setCreating] = useState(false);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(
    null,
  );
  const [selectedTalentId, setSelectedTalentId] = useState<string | null>(null);
  const [mountCreate, setMountCreate] = useState(false);
  const [mountDetail, setMountDetail] = useState(false);
  const [mountTalent, setMountTalent] = useState(false);

  useEffect(() => {
    if (creating) setMountCreate(true);
  }, [creating]);
  useEffect(() => {
    if (selectedListingId) setMountDetail(true);
  }, [selectedListingId]);
  useEffect(() => {
    if (selectedTalentId) setMountTalent(true);
  }, [selectedTalentId]);

  const firstName = (
    company.data?.representativeName ||
    me.data?.user.firstName ||
    company.data?.companyName ||
    "Team"
  )
    .split(" ")[0]
    ?.toUpperCase();

  const d = dashboard.data;
  const liveList =
    d?.liveListings && d.liveListings.length > 0
      ? d.liveListings
      : d?.liveListing
        ? [
            {
              id: d.liveListing.id,
              type: "COLLAB" as const,
              title: d.liveListing.title,
              categoryCodes: [],
              cityIds: d.liveListing.cityIds,
              isRemote: false,
              compensationType: null,
              budgetMinPaise: null,
              budgetMaxPaise: null,
              barterValuePaise: null,
              reimbursementCapPaise: null,
              applyBy: d.liveListing.applyBy,
              applied: d.liveListing.applied,
              reviewed: d.liveListing.reviewed,
              shortlisted: d.liveListing.shortlisted,
              selected: d.liveListing.selected,
              newSinceYesterday: d.liveListing.newSinceYesterday,
              recentPhotos: d.liveListing.recentPhotos,
            },
          ]
        : [];

  const recommended = talent.items.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Dark Velvet Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-[#111114] p-6 text-white sm:p-8">
        <div
          className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-brand/20 blur-3xl"
          aria-hidden
        />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-xl space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-light">
              {greeting().toUpperCase()}, {firstName}
            </p>
            <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Find the right face for it.
            </h1>
            <p className="text-sm text-white/75">
              {d
                ? `${d.newApplicantsThisWeek} new application${d.newApplicantsThisWeek === 1 ? "" : "s"} this week · ${d.activeConversations} active conversation${d.activeConversations === 1 ? "" : "s"}`
                : "Launch a brand collab or casting call and review matched talent."}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                variant="outline"
                asChild
                className="border-white/20 bg-white/5 text-white hover:bg-white/15 hover:text-white"
              >
                <Link href="/company/talent">Explore talent</Link>
              </Button>
            </div>
          </div>

          {/* 3 Hero KPI Boxes */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <Link
              href="/company/listings?status=LIVE"
              className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3.5 transition-colors hover:bg-white/[0.08]"
            >
              <p className="font-display text-2xl font-bold text-white tabular-nums">
                {liveList.length}
              </p>
              <p className="mt-0.5 text-[11px] text-white/70">Live campaigns</p>
            </Link>
            <Link
              href="/company/listings"
              className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3.5 transition-colors hover:bg-white/[0.08]"
            >
              <p className="font-display text-2xl font-bold text-white tabular-nums">
                {d?.newApplicants ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-white/70">New applicants</p>
            </Link>
            <Link
              href="/company/shortlists"
              className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3.5 transition-colors hover:bg-white/[0.08]"
            >
              <p className="font-display text-2xl font-bold text-white tabular-nums">
                {d?.shortlisted ?? 0}
              </p>
              <p className="mt-0.5 text-[11px] text-white/70">Shortlisted</p>
            </Link>
          </div>
        </div>
      </section>

      {/* Your hiring pipeline */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">
              Your hiring pipeline
            </h2>
            <p className="text-xs text-muted-foreground">
              Live campaigns and real-time applicant funnel counts.
            </p>
          </div>
          <Link
            href="/company/listings"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            View all campaigns
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        {liveList.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card p-8 text-center">
            <p className="font-display text-base font-semibold text-foreground">
              No live campaigns yet
            </p>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Create your first Brand Collab or Casting Call brief to start
              receiving matched talent applications.
            </p>
            <Button
              size="sm"
              className="mt-4"
              onClick={() => setCreating(true)}
            >
              <Plus className="h-4 w-4" />
              Create campaign
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {liveList.slice(0, 4).map((l) => (
              <CampaignCard
                key={l.id}
                item={{
                  id: l.id,
                  type: l.type,
                  status: "LIVE",
                  title: l.title,
                  categoryCodes: l.categoryCodes,
                  cityIds: l.cityIds,
                  isRemote: l.isRemote,
                  compensationType: l.compensationType,
                  budgetMinPaise: l.budgetMinPaise,
                  budgetMaxPaise: l.budgetMaxPaise,
                  barterValuePaise: l.barterValuePaise,
                  reimbursementCapPaise: l.reimbursementCapPaise,
                  applyBy: l.applyBy,
                  appliedCount: l.applied,
                  shortlistedCount: l.shortlisted,
                  selectedCount: l.selected,
                }}
                onView={(id) => setSelectedListingId(id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Recommended talent */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">
              Recommended talent
            </h2>
            <p className="text-xs text-muted-foreground">
              Verified creators and performers matching your company profile.
            </p>
          </div>
          <Link
            href="/company/talent"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            Explore talent
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        {recommended.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-center text-xs text-muted-foreground">
            Browse verified creators and actors in{" "}
            <Link
              href="/company/talent"
              className="font-medium text-brand hover:underline"
            >
              Find talent
            </Link>
            .
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recommended.map((t) => {
              const name = t.stageName || t.displayName;
              const city = look.city(t.cityId) || "India";
              const category = t.categoryCodes[0]
                ? look.category(t.categoryCodes[0])
                : "Talent";
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTalentId(t.id)}
                  className="group flex items-start gap-3.5 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-brand/40"
                >
                  {t.profilePhoto?.url ? (
                    <MediaPreview
                      media={t.profilePhoto}
                      variant="w320"
                      className="h-14 w-14 shrink-0 rounded-xl object-cover"
                      alt={name}
                    />
                  ) : (
                    <NameAvatar name={name} size="md" />
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1 truncate font-display text-sm font-semibold text-foreground group-hover:text-brand">
                        <span className="truncate">{name}</span>
                        {t.kycVerified && <VerifiedTick />}
                      </span>
                      {typeof t.matchPercent === "number" && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand tabular-nums">
                          <Sparkles className="h-2.5 w-2.5" aria-hidden />
                          {t.matchPercent}% match
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {category} · {city}
                    </p>
                    <p className="text-xs font-medium text-foreground tabular-nums">
                      {formatCount(t.followersTotal)} followers
                      {t.engagementRate ? ` · ${t.engagementRate}% ER` : ""}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Workspace updates */}
      <RecentActivity />

      {mountCreate && (
        <CreateCampaignDrawer
          open={creating}
          onOpenChange={setCreating}
          onCreated={(listing) => setSelectedListingId(listing.id)}
        />
      )}

      {mountDetail && (
        <CampaignDetailDrawer
          listingId={selectedListingId}
          open={Boolean(selectedListingId)}
          onOpenChange={(open) => {
            if (!open) setSelectedListingId(null);
          }}
        />
      )}

      {mountTalent && (
        <TalentProfileDrawer
          talentId={selectedTalentId}
          open={Boolean(selectedTalentId)}
          onOpenChange={(open) => {
            if (!open) setSelectedTalentId(null);
          }}
        />
      )}
    </div>
  );
}
