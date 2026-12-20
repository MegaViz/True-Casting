"use client";

import type { ReactNode } from "react";
import type { ProfileEditSection } from "@/app/(app)/(talent)/home/profile/components/profile-inline-editor";
import type { ProfileMode } from "@/app/(app)/(talent)/home/profile/components/profile-sidebar";
import { SocialPlatformIcon } from "@/components/common/social-icon";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CalendarIcon,
  Clock,
  Coins,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Globe,
  IdCard,
  IndianRupee,
  Layers,
  MapPin,
  Megaphone,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  User,
  UserCheck,
  Users,
  Video,
} from "@/components/ui/icons";
import { MediaGallery } from "@/components/ui/media-viewer";
import { Pill } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import type {
  DeliverableKind,
  MediaView,
  OwnTalentProfile,
  RateSuggestions,
} from "@/lib/api/types";
import { formatCount, formatDate, formatPaise, humanize } from "@/lib/format";
import { RATE_CARD_FORM } from "@/lib/rate-card";
import { safeHref } from "@/lib/safe-href";
import { socialProfileUrl } from "@/lib/talent-display";
import { cn } from "@/lib/utils";
import type { catalogLookups } from "@/services/catalog";

interface SharedPanelProps {
  profile: OwnTalentProfile;
  look: ReturnType<typeof catalogLookups>;
  onEdit: (section: ProfileEditSection) => void;
}

function SectionIcon({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "brand" | "emerald" | "amber";
}) {
  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
        tone === "brand" && "border-brand/25 bg-brand/10 text-brand",
        tone === "emerald" &&
          "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
        tone === "amber" &&
          "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400",
        tone === "default" &&
          "border-border bg-surface-raised text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

function DeliverableIconBadge({ kind }: { kind: DeliverableKind }) {
  if (kind === "IG_REEL" || kind === "IG_STORY") {
    return (
      <SocialPlatformIcon
        platform="INSTAGRAM"
        className="h-8 w-8 rounded-lg"
        iconClassName="h-4 w-4"
      />
    );
  }
  if (kind === "YT_VIDEO") {
    return (
      <SocialPlatformIcon
        platform="YOUTUBE"
        className="h-8 w-8 rounded-lg"
        iconClassName="h-4 w-4"
      />
    );
  }
  if (kind === "FB_REEL" || kind === "FB_POST") {
    return (
      <SocialPlatformIcon
        platform="FACEBOOK"
        className="h-8 w-8 rounded-lg"
        iconClassName="h-4 w-4"
      />
    );
  }
  return (
    <SectionIcon tone="amber">
      <CalendarIcon className="h-4 w-4" aria-hidden />
    </SectionIcon>
  );
}

function MetricTile({
  icon,
  label,
  value,
  tabular = false,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  tabular?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border/80 bg-surface-raised/50 p-3.5">
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p
          className={cn(
            "mt-0.5 truncate font-display text-lg font-bold text-foreground",
            tabular && "tabular-nums",
          )}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

function SocialChannelCard({
  channel,
}: {
  channel: OwnTalentProfile["social"][number];
}) {
  const href = channel.handle
    ? safeHref(
        socialProfileUrl(channel.platform, channel.handle, channel.profileUrl),
      )
    : channel.profileUrl
      ? safeHref(channel.profileUrl)
      : undefined;

  const secondaryMetric =
    channel.engagementRate !== null
      ? `${channel.engagementRate}% ER`
      : channel.avgViews !== null
        ? `${formatCount(channel.avgViews)} avg`
        : "Followers";

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface/65 px-3.5 py-3 text-xs transition-colors hover:border-border-strong">
      <div className="flex min-w-0 items-center gap-3">
        <SocialPlatformIcon
          platform={channel.platform}
          className="h-9 w-9 rounded-xl"
          iconClassName="h-4 w-4"
        />
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5">
            <p className="truncate font-semibold text-foreground">
              {channel.handle
                ? `@${channel.handle.replace(/^@/, "")}`
                : humanize(channel.platform)}
            </p>
            {href && (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${humanize(channel.platform)} profile`}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-brand sm:h-auto sm:w-auto"
              >
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            )}
          </div>
          <p className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            {channel.badge === "verified" ? (
              <>
                <BadgeCheck className="h-3 w-3 text-emerald-500" aria-hidden />
                <span className="text-emerald-700 dark:text-emerald-400">
                  Verified API stats
                </span>
              </>
            ) : (
              <>
                <Clock className="h-3 w-3" aria-hidden />
                <span>Self-reported</span>
              </>
            )}
          </p>
        </div>
      </div>

      <div className="shrink-0 text-right tabular-nums">
        <p className="text-sm font-bold text-foreground">
          {formatCount(channel.followers)}
        </p>
        <p className="text-xs text-muted-foreground">{secondaryMetric}</p>
      </div>
    </div>
  );
}

export function CreatorOverviewPanel({
  profile,
  look,
  onEdit,
  onOpenRatesTab,
}: SharedPanelProps & { onOpenRatesTab: () => void }) {
  return (
    <div className="space-y-4">
      {/* Creator snapshot */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <SectionIcon tone="brand">
              <Sparkles className="h-4 w-4" aria-hidden />
            </SectionIcon>
            <div>
              <h2 className="font-display text-base font-semibold text-foreground">
                Creator snapshot
              </h2>
              <p className="text-xs text-muted-foreground">
                Your reach, niches, and connected social proof
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEdit("creator")}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Edit creator details
          </Button>
        </div>

        {profile.bio ? (
          <p className="whitespace-pre-line rounded-lg border border-border/60 bg-surface-raised/35 px-3.5 py-3 text-sm leading-relaxed text-text-secondary">
            {profile.bio}
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-brand/30 bg-brand/5 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-foreground">
              <FileText className="h-4 w-4 shrink-0 text-brand" aria-hidden />
              <span>
                Write a short bio so brands and casting teams understand your
                style.
              </span>
              <span className="rounded-full bg-brand/15 px-2 py-0.5 text-xs font-semibold text-brand">
                +5%
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onEdit("basic")}
              className="border-brand/30 text-brand hover:bg-brand/10 hover:text-brand"
            >
              <Pencil className="h-3 w-3" aria-hidden />
              Add bio
            </Button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <MetricTile
            icon={
              <SectionIcon tone="brand">
                <Users className="h-4 w-4" aria-hidden />
              </SectionIcon>
            }
            label="Total followers"
            value={formatCount(profile.followersTotal)}
            tabular
          />
          <MetricTile
            icon={
              profile.primaryPlatform ? (
                <SocialPlatformIcon
                  platform={profile.primaryPlatform}
                  className="h-8 w-8 rounded-lg"
                  iconClassName="h-4 w-4"
                />
              ) : (
                <SectionIcon>
                  <Megaphone className="h-4 w-4" aria-hidden />
                </SectionIcon>
              )
            }
            label="Primary platform"
            value={
              profile.primaryPlatform
                ? humanize(profile.primaryPlatform)
                : "Not set"
            }
          />
          <MetricTile
            icon={
              <SectionIcon tone="amber">
                <IndianRupee className="h-4 w-4" aria-hidden />
              </SectionIcon>
            }
            label="Starting rate"
            value={
              profile.minRatePaise ? formatPaise(profile.minRatePaise) : "—"
            }
            tabular
          />
        </div>

        {/* Niches */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              Content niches
            </span>
            {(!profile.creator || profile.creator.nicheCodes.length === 0) && (
              <button
                type="button"
                onClick={() => onEdit("creator")}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline max-sm:min-h-11"
              >
                <Plus className="h-3 w-3" aria-hidden />
                Add niches
              </button>
            )}
          </div>
          {profile.creator && profile.creator.nicheCodes.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {profile.creator.nicheCodes.map((n) => (
                <Pill key={n}>{look.niche(n)}</Pill>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No niches selected yet.
            </p>
          )}
        </div>

        {/* Connected social channels */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <p className="text-xs font-semibold text-muted-foreground">
                Connected social channels
              </p>
              {profile.social.length > 0 && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                  {profile.social.length}
                </span>
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onEdit("creator")}
              className="px-2 text-xs text-brand hover:bg-brand/8 hover:text-brand sm:h-7 max-sm:min-h-11"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Manage channels
            </Button>
          </div>

          {profile.social.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {profile.social.map((s) => (
                <SocialChannelCard key={s.platform} channel={s} />
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-surface-raised/40 px-4 py-3">
              <p className="text-xs text-muted-foreground">
                Connect Instagram, YouTube, or Facebook to showcase your reach.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onEdit("creator")}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Connect channel
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Rate card preview */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <SectionIcon tone="amber">
              <IndianRupee className="h-4 w-4" aria-hidden />
            </SectionIcon>
            <div>
              <h2 className="font-display text-base font-semibold text-foreground">
                Rate card
              </h2>
              <p className="text-xs text-muted-foreground">
                Standard deliverable pricing visible to brands
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onEdit("rates")}
              className="text-xs"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden />
              Edit
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onOpenRatesTab}
            >
              Manage rates
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Button>
          </div>
        </div>

        {profile.creator && profile.creator.rateCard.length > 0 ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {profile.creator.rateCard.map((row) => {
              const meta = RATE_CARD_FORM.find(
                (r) =>
                  r.kind === row.deliverable ||
                  (r.kind === "FB_REEL" && row.deliverable === "FB_POST"),
              );
              return (
                <div
                  key={row.deliverable}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface-raised/45 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <DeliverableIconBadge kind={row.deliverable} />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {meta?.label ?? humanize(row.deliverable)}
                      </p>
                      {meta?.unitHint && (
                        <p className="text-xs text-muted-foreground">
                          {meta.unitHint}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-foreground tabular-nums">
                    {formatPaise(row.pricePaise)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-surface-raised/40 px-4 py-3">
            <p className="text-xs text-muted-foreground">
              Add your deliverable prices so brands know what to expect.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onEdit("rates")}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Set rates
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function CastingMetricsGrid({
  profile,
  onEdit,
}: {
  profile: OwnTalentProfile;
  onEdit: (section: ProfileEditSection) => void;
}) {
  if (!profile.casting) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-surface-raised/40 px-4 py-3">
        <p className="text-xs text-muted-foreground">
          Complete your casting details (height, screen age, skills, base city,
          and scene comfort) to match with casting calls.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onEdit("casting")}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Add casting details
        </Button>
      </div>
    );
  }

  const ageRange =
    profile.casting.screenAgeMin || profile.casting.screenAgeMax
      ? `${profile.casting.screenAgeMin ?? 18}–${profile.casting.screenAgeMax ?? 60} yrs`
      : "—";

  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <MetricTile
        icon={
          <SectionIcon>
            <User className="h-4 w-4" aria-hidden />
          </SectionIcon>
        }
        label="Height"
        value={
          profile.casting.heightCm ? `${profile.casting.heightCm} cm` : "—"
        }
        tabular
      />
      <MetricTile
        icon={
          <SectionIcon>
            <UserCheck className="h-4 w-4" aria-hidden />
          </SectionIcon>
        }
        label="Body type"
        value={
          profile.casting.bodyType ? humanize(profile.casting.bodyType) : "—"
        }
      />
      <MetricTile
        icon={
          <SectionIcon>
            <CalendarIcon className="h-4 w-4" aria-hidden />
          </SectionIcon>
        }
        label="Screen age"
        value={ageRange}
        tabular
      />
      <MetricTile
        icon={
          <SectionIcon tone="amber">
            <IndianRupee className="h-4 w-4" aria-hidden />
          </SectionIcon>
        }
        label="Shoot day rate"
        value={formatPaise(
          profile.casting.dayRatePaise ?? profile.dayRatePaise,
        )}
        tabular
      />
    </dl>
  );
}

export function CastingOverviewPanel({
  profile,
  look,
  castingPhotos,
  onEdit,
}: SharedPanelProps & { castingPhotos: MediaView[] }) {
  const showreelHref = profile.casting?.showreelUrl
    ? safeHref(profile.casting.showreelUrl)
    : undefined;
  const sceneCodes = profile.casting?.sceneComfortCodes ?? [];
  const skills = profile.casting?.skills ?? [];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <SectionIcon tone="brand">
              <Film className="h-4 w-4" aria-hidden />
            </SectionIcon>
            <div>
              <h2 className="font-display text-base font-semibold text-foreground">
                Casting details
              </h2>
              <p className="text-xs text-muted-foreground">
                Physical attributes, comfort preferences, and headshots
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEdit("casting")}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Edit casting profile
          </Button>
        </div>

        <CastingMetricsGrid profile={profile} onEdit={onEdit} />

        {(profile.casting?.baseCityId || showreelHref) && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {profile.casting?.baseCityId && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-surface-raised/50 px-3 py-1.5 text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 text-brand" aria-hidden />
                <span>Base city:</span>
                <span className="font-semibold text-foreground">
                  {look.city(profile.casting.baseCityId)}
                </span>
              </div>
            )}

            {showreelHref && (
              <a
                href={showreelHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-surface-raised/50 px-3 py-1.5 font-medium text-brand transition-colors hover:bg-hover"
              >
                <Video className="h-3.5 w-3.5" aria-hidden />
                <span>Watch showreel</span>
                <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            )}
          </div>
        )}

        {sceneCodes.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              Scene comfort
            </p>
            <div className="flex flex-wrap gap-1.5">
              {sceneCodes.map((code) => (
                <Pill key={code} tone="info">
                  {look.scene(code)}
                </Pill>
              ))}
            </div>
          </div>
        )}

        {skills.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              Skills &amp; training
            </p>
            <div className="flex flex-wrap gap-1.5">
              {skills.map((skill) => (
                <Pill key={skill}>{skill}</Pill>
              ))}
            </div>
          </div>
        )}

        {castingPhotos.length > 0 ? (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <IdCard className="h-3.5 w-3.5" aria-hidden />
              Casting headshots ({castingPhotos.length})
            </p>
            <MediaGallery items={castingPhotos} />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-surface-raised/40 px-4 py-3">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <IdCard className="h-4 w-4 shrink-0" aria-hidden />
              Upload casting headshots so casting directors can review your
              look.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onEdit("casting")}
            >
              <UploadCloud className="h-3.5 w-3.5" aria-hidden />
              Upload headshots
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function PortfolioTabPanel({
  profile,
  mode,
  sampleReels,
  castingPhotos,
  showreels,
  portfolioMedia,
  onEdit,
}: {
  profile: OwnTalentProfile;
  mode: ProfileMode;
  sampleReels: MediaView[];
  castingPhotos: MediaView[];
  showreels: MediaView[];
  portfolioMedia: MediaView[];
  onEdit: (section: ProfileEditSection) => void;
}) {
  const reelUrls = profile.creator?.sampleReelUrls ?? [];
  const showreelHref = profile.casting?.showreelUrl
    ? safeHref(profile.casting.showreelUrl)
    : undefined;

  const isEmpty =
    sampleReels.length === 0 &&
    castingPhotos.length === 0 &&
    showreels.length === 0 &&
    portfolioMedia.length === 0 &&
    reelUrls.length === 0 &&
    !showreelHref;

  const editSection: ProfileEditSection =
    mode === "CASTING" ? "casting" : "creator";

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <SectionIcon tone="brand">
              <Film className="h-4 w-4" aria-hidden />
            </SectionIcon>
            <div>
              <h2 className="font-display text-base font-semibold text-foreground">
                Media &amp; portfolio
              </h2>
              <p className="text-xs text-muted-foreground">
                Reels, headshots, showreel, and past work samples
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEdit(editSection)}
          >
            <UploadCloud className="h-3.5 w-3.5" aria-hidden />
            Upload or edit media
          </Button>
        </div>

        {sampleReels.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Video className="h-3.5 w-3.5" aria-hidden />
              Sample reels ({sampleReels.length})
            </p>
            <MediaGallery items={sampleReels} />
          </div>
        )}

        {reelUrls.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              Reel links ({reelUrls.length})
            </p>
            <ul className="space-y-2 text-xs">
              {reelUrls.map((url, idx) => {
                const href = safeHref(url);
                const title = profile.creator?.sampleReelTitles[idx] || url;
                return (
                  <li
                    key={`${url}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface-raised/40 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand/25 bg-brand/10 text-brand">
                        <Play className="h-3.5 w-3.5" aria-hidden />
                      </span>
                      <span className="truncate font-medium text-foreground">
                        {title}
                      </span>
                    </div>
                    {href && (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-brand hover:underline"
                      >
                        Watch
                        <ExternalLink className="h-3 w-3" aria-hidden />
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {castingPhotos.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <IdCard className="h-3.5 w-3.5" aria-hidden />
              Casting photos ({castingPhotos.length})
            </p>
            <MediaGallery items={castingPhotos} />
          </div>
        )}

        {(showreels.length > 0 || showreelHref) && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Film className="h-3.5 w-3.5" aria-hidden />
              Showreel
            </p>
            {showreels.length > 0 && <MediaGallery items={showreels} />}
            {showreelHref && (
              <a
                href={showreelHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface-raised/40 px-3.5 py-2.5 text-xs transition-colors hover:border-border-strong"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand/25 bg-brand/10 text-brand">
                    <Play className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  <span className="truncate font-medium text-foreground">
                    {profile.casting?.showreelUrl}
                  </span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 font-medium text-brand">
                  Watch
                  <ExternalLink className="h-3 w-3" aria-hidden />
                </span>
              </a>
            )}
          </div>
        )}

        {portfolioMedia.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Layers className="h-3.5 w-3.5" aria-hidden />
              Portfolio items ({portfolioMedia.length})
            </p>
            <MediaGallery items={portfolioMedia} />
          </div>
        )}

        {isEmpty && (
          <EmptyState
            illustration="projects"
            compact
            title="No portfolio media uploaded yet"
            description="Add reels, headshots, or portfolio files to stand out in company searches and applications."
            action={
              <Button
                type="button"
                size="sm"
                onClick={() => onEdit(editSection)}
              >
                <UploadCloud className="h-3.5 w-3.5" aria-hidden />
                Upload media
              </Button>
            }
          />
        )}
      </div>
    </div>
  );
}

export function RatesTabPanel({
  profile,
  look,
  suggestions,
  onEdit,
}: SharedPanelProps & { suggestions: RateSuggestions | undefined }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <SectionIcon tone="amber">
              <IndianRupee className="h-4 w-4" aria-hidden />
            </SectionIcon>
            <div>
              <h2 className="font-display text-base font-semibold text-foreground">
                Rate card &amp; availability
              </h2>
              {profile.creator?.rateCardUpdatedAt ? (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="h-3 w-3" aria-hidden />
                  Last updated {formatDate(profile.creator.rateCardUpdatedAt)}
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Set clear rates per deliverable and shoot day
                </p>
              )}
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEdit("rates")}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Edit rates
          </Button>
        </div>

        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border/80 bg-surface/40">
          {RATE_CARD_FORM.map((row) => {
            const saved = profile.creator?.rateCard.find(
              (r) =>
                r.deliverable === row.kind ||
                (row.kind === "FB_REEL" && r.deliverable === "FB_POST"),
            );
            return (
              <div
                key={row.kind}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <DeliverableIconBadge kind={row.kind} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {row.label}
                    </p>
                    {row.unitHint && (
                      <p className="text-xs text-muted-foreground">
                        Billed {row.unitHint}
                      </p>
                    )}
                  </div>
                </div>
                <span
                  className={cn(
                    "shrink-0 font-semibold tabular-nums",
                    saved ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {saved
                    ? `${formatPaise(saved.pricePaise)}${row.unitHint ? ` ${row.unitHint}` : ""}`
                    : "Not set"}
                </span>
              </div>
            );
          })}

          <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <div className="flex min-w-0 items-center gap-3">
              <SectionIcon>
                <Film className="h-4 w-4" aria-hidden />
              </SectionIcon>
              <span className="font-medium text-foreground">
                Shoot day rate
              </span>
            </div>
            <span
              className={cn(
                "shrink-0 font-semibold tabular-nums",
                (profile.dayRatePaise ?? profile.casting?.dayRatePaise)
                  ? "text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {(profile.dayRatePaise ?? profile.casting?.dayRatePaise)
                ? formatPaise(
                    profile.dayRatePaise ?? profile.casting?.dayRatePaise,
                  )
                : "Not set"}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <div className="flex min-w-0 items-center gap-3">
              <SectionIcon>
                <Coins className="h-4 w-4" aria-hidden />
              </SectionIcon>
              <span className="font-medium text-foreground">
                Minimum campaign rate
              </span>
            </div>
            <span
              className={cn(
                "shrink-0 font-semibold tabular-nums",
                profile.minRatePaise
                  ? "text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {profile.minRatePaise
                ? formatPaise(profile.minRatePaise)
                : "Not set"}
            </span>
          </div>
        </div>

        {profile.ratesNote && (
          <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-surface-raised/50 p-3.5 text-xs text-muted-foreground">
            <FileText className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold text-foreground">Rate note</p>
              <p className="mt-0.5">{profile.ratesNote}</p>
            </div>
          </div>
        )}

        {suggestions && suggestions.suggestions.length > 0 && (
          <div className="rounded-xl border border-brand/20 bg-brand/5 p-4 space-y-2.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden />
              Suggested ranges for {humanize(suggestions.followerTier)} creators
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {suggestions.suggestions.map((s) => (
                <div
                  key={`${s.categoryCode}-${s.scope}`}
                  className="flex items-center justify-between rounded-lg border border-border/60 bg-card/80 px-3 py-2 text-xs text-muted-foreground"
                >
                  <span>{look.category(s.categoryCode)}</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatPaise(s.minPaise)} – {formatPaise(s.maxPaise)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function PreferencesTabPanel({
  profile,
  look,
  availabilityPending,
  onToggleAvailability,
  onEdit,
}: SharedPanelProps & {
  availabilityPending: boolean;
  onToggleAvailability: (next: boolean) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-5 space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-start gap-3">
            <SectionIcon
              tone={profile.openToOpportunities ? "emerald" : "default"}
            >
              {profile.openToOpportunities ? (
                <Eye className="h-4 w-4" aria-hidden />
              ) : (
                <EyeOff className="h-4 w-4" aria-hidden />
              )}
            </SectionIcon>
            <div>
              <h2 className="font-display text-base font-semibold text-foreground">
                Open to opportunities
              </h2>
              <p className="text-xs text-muted-foreground">
                When enabled, your profile appears in company talent searches
                and recommendations.
              </p>
            </div>
          </div>
          <Switch
            checked={profile.openToOpportunities}
            disabled={availabilityPending}
            onCheckedChange={onToggleAvailability}
            aria-label="Open to opportunities"
          />
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <Briefcase
                className="h-3.5 w-3.5 text-muted-foreground"
                aria-hidden
              />
              Roles &amp; categories
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onEdit("roles")}
            >
              <Pencil className="h-3 w-3" aria-hidden />
              Edit
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {profile.categoryCodes.length > 0 ? (
              profile.categoryCodes.map((c) => (
                <Pill key={c}>{look.category(c)}</Pill>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">
                None selected
              </span>
            )}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-border/60 pt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <Megaphone
                className="h-3.5 w-3.5 text-muted-foreground"
                aria-hidden
              />
              Open to collaborations
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onEdit("open-to")}
            >
              <Pencil className="h-3 w-3" aria-hidden />
              Edit
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {profile.interestCodes.length > 0 ? (
              profile.interestCodes.map((i) => (
                <Pill key={i}>{look.interest(i)}</Pill>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">
                None selected
              </span>
            )}
          </div>
        </div>

        <div className="space-y-2.5 border-t border-border/60 pt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <Globe
                className="h-3.5 w-3.5 text-muted-foreground"
                aria-hidden
              />
              Languages
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onEdit("basic")}
            >
              <Pencil className="h-3 w-3" aria-hidden />
              Edit
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {profile.languageCodes.length > 0 ? (
              profile.languageCodes.map((l) => (
                <Pill key={l} tone="info">
                  {look.language(l)}
                </Pill>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">
                None selected
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
