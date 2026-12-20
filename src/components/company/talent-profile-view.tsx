"use client";

/**
 * Talent profile as companies see it (no contact details): container-aware
 * layout — crisp single-column casting dossier inside drawers (< 820px) and
 * balanced 2-column workspace on full pages (>= 820px).
 */
import { useState } from "react";
import { Section } from "@/components/common/page-parts";
import { LinksList } from "@/components/common/profile-links";
import { SocialPlatformIcon } from "@/components/common/social-icon";
import { VerifiedTick } from "@/components/common/verified-tick";
import {
  ExternalLink,
  Film,
  Globe,
  Lock,
  Play,
  Sparkles,
} from "@/components/ui/icons";
import { MediaGallery, MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { Pill } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import type {
  MediaView,
  TalentMediaItem,
  TalentProfile,
} from "@/lib/api/types";
import {
  formatCount,
  formatPaise,
  formatRelative,
  humanize,
} from "@/lib/format";
import { RATE_CARD_FORM } from "@/lib/rate-card";
import { safeHref } from "@/lib/safe-href";
import {
  responseLabel,
  socialProfileUrl,
  updatedLabel,
} from "@/lib/talent-display";
import { cn } from "@/lib/utils";
import { catalogLookups, useCatalog } from "@/services/catalog";

const mediaOf = (items: TalentMediaItem[]) =>
  items.map((item) => item.media).filter((m): m is MediaView => m !== null);

/** Link tiles for reels kept on Instagram, YouTube or Facebook. */
function ReelLinks({ urls, titles }: { urls: string[]; titles: string[] }) {
  if (urls.length === 0) return null;
  return (
    <ul className="space-y-2 text-sm">
      {urls.map((url, i) => (
        <li key={url}>
          <a
            href={safeHref(url)}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between gap-3 rounded-lg border border-border/80 bg-surface-raised/45 px-3 py-2.5 transition-colors hover:border-border-strong hover:bg-hover/70"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand/10 text-brand">
                <Play className="h-3.5 w-3.5" aria-hidden />
              </span>
              <span className="truncate font-medium text-foreground">
                {titles[i] || `Reel ${i + 1}`}
              </span>
            </span>
            <ExternalLink
              className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
              aria-hidden
            />
          </a>
        </li>
      ))}
    </ul>
  );
}

function EmptyMediaNote({ label }: { label: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border/80 bg-surface-raised/25 px-3.5 py-4 text-center text-xs text-muted-foreground">
      {label}
    </div>
  );
}

export function TalentHeader({ profile }: { profile: TalentProfile }) {
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const displayName = profile.stageName || profile.displayName;
  const metaParts = [
    profile.age !== null ? `${profile.age} yrs` : null,
    profile.gender ? humanize(profile.gender) : null,
    look.city(profile.cityId),
  ].filter(Boolean);

  return (
    <div className="flex items-start gap-4">
      {profile.profilePhoto?.url ? (
        <MediaPreview
          media={profile.profilePhoto}
          variant="w320"
          className="h-18 w-18 shrink-0 rounded-2xl ring-1 ring-border/80"
          alt={profile.displayName}
        />
      ) : (
        <NameAvatar name={profile.displayName} size="xl" variant="rounded" />
      )}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="flex min-w-0 items-center gap-1.5 font-display text-xl font-bold tracking-tight text-foreground">
            <span className="truncate">{displayName}</span>
            {profile.kycVerified && <VerifiedTick />}
          </h2>
          {profile.matchPercent != null && (
            <Pill tone="brand">{profile.matchPercent}% match</Pill>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          <span className="font-medium text-foreground/75">
            @{profile.handle}
          </span>
          {metaParts.length > 0 && (
            <>
              <span aria-hidden>·</span>
              <span>{metaParts.join(" · ")}</span>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {profile.kycVerified && <Pill tone="success">KYC verified</Pill>}
          {profile.categoryCodes.map((code) => (
            <Pill key={code}>{look.category(code)}</Pill>
          ))}
        </div>
      </div>
    </div>
  );
}

function TalentIdentityCard({
  profile,
  languages,
}: {
  profile: TalentProfile;
  languages: string;
}) {
  const replyWindow = responseLabel(profile.responseMinutes);
  const stats = [
    {
      label: "Total reach",
      value: formatCount(profile.followersTotal),
    },
    {
      label: "Minimum rate",
      value: formatPaise(profile.minRatePaise),
    },
    {
      label: "Day rate",
      value: formatPaise(profile.dayRatePaise),
    },
    {
      label: "Last active",
      value: formatRelative(profile.lastActiveAt),
      hint: replyWindow ? `Replies in ${replyWindow}` : undefined,
    },
  ];

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="space-y-4 p-5">
        <TalentHeader profile={profile} />
        {profile.bio && (
          <p className="max-w-[65ch] whitespace-pre-line text-sm leading-relaxed text-foreground/90">
            {profile.bio}
          </p>
        )}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="font-medium text-foreground/80">Languages:</span>
          <span>{languages}</span>
        </div>
      </div>

      <dl className="grid grid-cols-2 divide-y divide-border/70 border-t border-border/70 bg-surface-raised/55 @[520px]:grid-cols-4 @[520px]:divide-x @[520px]:divide-y-0 @[820px]:grid-cols-2 @[820px]:divide-x-0 @[820px]:divide-y">
        {stats.map((stat, index) => (
          <div
            key={stat.label}
            className={cn(
              "px-4 py-3",
              index % 2 === 1 &&
                "border-l border-border/70 @[520px]:border-l-0 @[820px]:border-l",
            )}
          >
            <dt className="text-xs font-medium text-muted-foreground">
              {stat.label}
            </dt>
            <dd className="mt-0.5 font-display text-base font-bold tracking-tight text-foreground tabular-nums">
              {stat.value ?? "—"}
            </dd>
            {stat.hint && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {stat.hint}
              </p>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}

function SocialProfilesSection({ profile }: { profile: TalentProfile }) {
  if (profile.social.length === 0) return null;
  return (
    <Section
      title="Social profiles"
      actions={
        profile.socialLocked ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface-raised px-2.5 py-1 text-xs font-medium text-muted-foreground">
            <Lock className="h-3 w-3" aria-hidden />
            Unlock chat to see handles
          </span>
        ) : undefined
      }
    >
      <ul className="divide-y divide-border/70 text-sm">
        {profile.social.map((account) => (
          <li
            key={account.platform}
            className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-surface-raised">
                <SocialPlatformIcon platform={account.platform} bare />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                  <span>{humanize(account.platform)}</span>
                  {account.handle ? (
                    <a
                      href={safeHref(
                        socialProfileUrl(
                          account.platform,
                          account.handle,
                          account.profileUrl,
                        ),
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate text-xs font-normal text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                    >
                      @{account.handle}
                    </a>
                  ) : (
                    <Lock
                      className="h-3 w-3 text-muted-foreground"
                      aria-label="Handle hidden until you unlock a chat"
                    />
                  )}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                  {formatCount(account.followers)} followers
                  {account.avgViews !== null &&
                    ` · ${formatCount(account.avgViews)} avg views`}
                  {account.engagementRate !== null &&
                    ` · ${account.engagementRate}% engagement`}
                </p>
              </div>
            </div>
            <Pill tone={account.badge === "verified" ? "success" : "neutral"}>
              {account.badge === "verified" ? "Verified" : "Self-reported"}
            </Pill>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function CreatorDetailsSection({
  creator,
  look,
}: {
  creator: NonNullable<TalentProfile["creator"]>;
  look: ReturnType<typeof catalogLookups>;
}) {
  const updated = updatedLabel(creator.rateCardUpdatedAt);

  return (
    <Section title="Creator details">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Niches</p>
          {creator.nicheCodes.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {creator.nicheCodes.map((code) => (
                <span
                  key={code}
                  className="inline-flex rounded-md border border-border/80 bg-surface-raised/70 px-2.5 py-0.5 text-xs font-medium text-foreground"
                >
                  {look.niche(code)}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-sm text-foreground">—</p>
          )}
        </div>
        <div>
          <p className="text-xs font-medium text-muted-foreground">Audience</p>
          <p className="mt-1 text-sm text-foreground">
            {creator.audienceNotes ?? "—"}
          </p>
        </div>
      </div>

      {creator.rateCard.length > 0 && (
        <div className="mt-4 border-t border-border/70 pt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-foreground">Rate card</p>
            {updated && (
              <span className="text-xs text-muted-foreground">{updated}</span>
            )}
          </div>
          <ul className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
            {creator.rateCard.map((entry) => {
              const rowMeta = RATE_CARD_FORM.find(
                (row) => row.kind === entry.deliverable,
              );
              return (
                <li
                  key={entry.deliverable}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border/80 bg-surface-raised/45 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {rowMeta?.label ?? humanize(entry.deliverable)}
                    </span>
                    {entry.note && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {entry.note}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-display text-sm font-bold text-foreground tabular-nums">
                    {formatPaise(entry.pricePaise)}
                    {rowMeta?.unitHint ? (
                      <span className="font-sans text-xs font-normal text-muted-foreground">
                        {` ${rowMeta.unitHint}`}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Section>
  );
}

function CastingDetailsSection({
  casting,
  look,
}: {
  casting: NonNullable<TalentProfile["casting"]>;
  look: ReturnType<typeof catalogLookups>;
}) {
  const specs = [
    {
      label: "Height",
      value: casting.heightCm ? `${casting.heightCm} cm` : "—",
    },
    {
      label: "Body type",
      value: casting.bodyType ? look.bodyType(casting.bodyType) : "—",
    },
    {
      label: "Screen age",
      value:
        casting.screenAgeMin !== null
          ? `${casting.screenAgeMin}–${casting.screenAgeMax ?? "?"}`
          : "—",
    },
    {
      label: "Day rate",
      value: formatPaise(casting.dayRatePaise),
    },
    {
      label: "Comfortable with",
      value: casting.sceneComfortCodes.map(look.scene).join(", ") || "—",
    },
    {
      label: "Skills",
      value: casting.skills.join(", ") || "—",
    },
  ];

  return (
    <Section title="Casting details">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3.5 text-sm sm:grid-cols-3">
        {specs.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">
              {item.label}
            </dt>
            <dd className="mt-0.5 break-words font-medium text-foreground">
              {item.value ?? "—"}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function CreatorTabPanel({
  profile,
  look,
}: {
  profile: TalentProfile;
  look: ReturnType<typeof catalogLookups>;
}) {
  const sampleReelMedia = mediaOf(profile.media.sampleReels);
  const sampleReelUrls = profile.creator?.sampleReelUrls ?? [];
  const sampleReelTitles = profile.creator?.sampleReelTitles ?? [];
  // Without a Casting tab, casting photos and showreel would be hidden; the talent counts them as portfolio (QA B_036).
  const portfolioMedia = mediaOf([
    ...profile.media.portfolio,
    ...(profile.casting
      ? []
      : [...profile.media.castingPhotos, ...profile.media.showreel]),
  ]);

  return (
    <>
      {profile.creator && (
        <CreatorDetailsSection creator={profile.creator} look={look} />
      )}
      <div className="grid gap-4 @[600px]:grid-cols-2">
        <Section title="Sample reels">
          <div className="space-y-3">
            <ReelLinks urls={sampleReelUrls} titles={sampleReelTitles} />
            {sampleReelMedia.length > 0 ? (
              <MediaGallery items={sampleReelMedia} />
            ) : sampleReelUrls.length === 0 ? (
              <EmptyMediaNote label="No reels uploaded yet" />
            ) : null}
          </div>
        </Section>
        <Section title="Portfolio">
          {portfolioMedia.length > 0 ? (
            <MediaGallery items={portfolioMedia} />
          ) : (
            <EmptyMediaNote label="No portfolio items yet" />
          )}
        </Section>
      </div>
    </>
  );
}

function CastingTabPanel({
  profile,
  casting,
  look,
}: {
  profile: TalentProfile;
  casting: NonNullable<TalentProfile["casting"]>;
  look: ReturnType<typeof catalogLookups>;
}) {
  const castingPhotoMedia = mediaOf(profile.media.castingPhotos);
  const showreelMedia = mediaOf(profile.media.showreel);

  return (
    <>
      <CastingDetailsSection casting={casting} look={look} />
      <div className="grid gap-4 @[600px]:grid-cols-2">
        <Section title="Casting photos">
          {castingPhotoMedia.length > 0 ? (
            <MediaGallery items={castingPhotoMedia} />
          ) : (
            <EmptyMediaNote label="No casting photos yet" />
          )}
        </Section>
        <Section title="Showreel">
          {showreelMedia.length > 0 ? (
            <MediaGallery items={showreelMedia} />
          ) : casting.showreelUrl ? (
            <ReelLinks urls={[casting.showreelUrl]} titles={["Showreel"]} />
          ) : (
            <EmptyMediaNote label="No showreel uploaded yet" />
          )}
        </Section>
      </div>
    </>
  );
}

export function TalentProfileView({ profile }: { profile: TalentProfile }) {
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const hasCreator = profile.creator !== null || profile.social.length > 0;
  const hasCasting = profile.casting !== null;
  const [tab, setTab] = useState<"creator" | "casting">(
    hasCreator || !hasCasting ? "creator" : "casting",
  );
  const languages = profile.languageCodes.map(look.language).join(", ") || "—";

  return (
    <div className="@container">
      <div className="grid items-start gap-4 @[820px]:grid-cols-[22rem_minmax(0,1fr)]">
        <aside className="space-y-4 @[820px]:sticky @[820px]:top-14">
          <TalentIdentityCard profile={profile} languages={languages} />
          <SocialProfilesSection profile={profile} />
          {profile.links.length > 0 && (
            <Section
              title="Portfolio links"
              actions={
                profile.socialLocked ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface-raised px-2.5 py-1 text-xs font-medium text-muted-foreground">
                    <Lock className="h-3 w-3" aria-hidden />
                    Unlock chat to open
                  </span>
                ) : undefined
              }
            >
              <LinksList links={profile.links} />
            </Section>
          )}
        </aside>

        <div className="min-w-0 space-y-4">
          {hasCreator && hasCasting && (
            <TabBar
              label="Profile tab"
              value={tab}
              onChange={setTab}
              items={[
                {
                  value: "creator",
                  label: "Creator",
                  icon: <Sparkles className="h-4 w-4" aria-hidden />,
                },
                {
                  value: "casting",
                  label: "Casting",
                  icon: <Film className="h-4 w-4" aria-hidden />,
                },
              ]}
            />
          )}

          {tab === "creator" && (
            <CreatorTabPanel profile={profile} look={look} />
          )}

          {tab === "casting" && profile.casting && (
            <CastingTabPanel
              profile={profile}
              casting={profile.casting}
              look={look}
            />
          )}
        </div>
      </div>
    </div>
  );
}
