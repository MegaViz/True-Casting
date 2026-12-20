"use client";

import { useState } from "react";
import type { ProfileEditSection } from "@/app/(app)/(talent)/home/profile/components/profile-inline-editor";
import type { CompletenessPendingItem } from "@/app/(app)/(talent)/home/utils/talent-completeness";
import { SocialPlatformIcon } from "@/components/common/social-icon";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  FileText,
  Film,
  Globe,
  Plus,
  Settings2,
  Sparkles,
} from "@/components/ui/icons";
import type { OwnTalentProfile, TalentLink } from "@/lib/api/types";
import { safeHref } from "@/lib/safe-href";
import { detectSocialPlatform } from "@/lib/social-links";
import { cn } from "@/lib/utils";

export type ProfileMode = "CREATOR" | "CASTING";

interface ProfileSidebarProps {
  profile: OwnTalentProfile;
  pending: CompletenessPendingItem[];
  mode: ProfileMode;
  onModeChange: (mode: ProfileMode) => void;
  onEdit: (section: ProfileEditSection) => void;
}

const LINK_TYPE_LABEL: Record<TalentLink["type"], string> = {
  PORTFOLIO: "Portfolio",
  SHOWREEL: "Showreel",
  PDF: "PDF deck",
};

function LinkKindBadge({ link }: { link: TalentLink }) {
  const platform = detectSocialPlatform(link.url ?? "", link.label);
  if (platform !== "OTHER") {
    return (
      <SocialPlatformIcon
        platform={platform}
        className="h-7 w-7 rounded-lg"
        iconClassName="h-3.5 w-3.5"
      />
    );
  }
  const Icon =
    link.type === "SHOWREEL" ? Film : link.type === "PDF" ? FileText : Globe;
  return (
    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-raised text-muted-foreground">
      <Icon className="h-3.5 w-3.5" aria-hidden />
    </span>
  );
}

function ProfileStrengthCard({
  completeness,
  pending,
  onEdit,
}: {
  completeness: number;
  pending: CompletenessPendingItem[];
  onEdit: (section: ProfileEditSection) => void;
}) {
  const [showAllSteps, setShowAllSteps] = useState(false);
  const topPending = pending[0];
  const extraPending = pending.slice(1);
  const complete = pending.length === 0;

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-lg border",
              complete
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-brand/25 bg-brand/10 text-brand",
            )}
          >
            {complete ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
            )}
          </span>
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Profile strength
          </span>
        </div>
        <span className="font-display text-lg font-bold text-foreground tabular-nums">
          {completeness}%
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Profile completeness"
        aria-valuenow={completeness}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            "h-full rounded-full transition-all duration-300",
            complete
              ? "bg-emerald-500"
              : "bg-gradient-to-r from-[#d7263d] to-[#ff5c70]",
          )}
          style={{ width: `${completeness}%` }}
        />
      </div>

      {topPending ? (
        <div className="space-y-2 pt-0.5">
          <div className="rounded-lg border border-border/80 bg-surface-raised/60 p-2.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground">
                  Next: {topPending.label}
                </p>
                {topPending.hint && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {topPending.hint}
                  </p>
                )}
              </div>
              <span className="shrink-0 rounded-full bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand tabular-nums">
                +{topPending.points}%
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onEdit(topPending.section)}
              className="w-full justify-between border-brand/25 text-brand hover:bg-brand/8 hover:text-brand"
            >
              <span>Complete now</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Button>
          </div>

          {extraPending.length > 0 && (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setShowAllSteps((cur) => !cur)}
                aria-expanded={showAllSteps}
                className="inline-flex w-full items-center justify-between rounded-md px-1 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11"
              >
                <span>
                  {showAllSteps
                    ? "Hide remaining steps"
                    : `${extraPending.length} more ${extraPending.length === 1 ? "step" : "steps"} to 100%`}
                </span>
                {showAllSteps ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                )}
              </button>

              {showAllSteps && (
                <ul className="space-y-1">
                  {extraPending.map((item) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => onEdit(item.section)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-border/70 bg-surface px-2.5 py-2 text-left text-xs transition-colors hover:border-border-strong hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="truncate font-medium text-foreground">
                          {item.label}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-muted-foreground tabular-nums">
                          +{item.points}%
                          <ChevronRight className="h-3 w-3" aria-hidden />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      ) : (
        <p className="flex items-center gap-1.5 rounded-lg border border-emerald-500/20 bg-emerald-500/8 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Profile is 100% complete
        </p>
      )}
    </div>
  );
}

function ProfileModeOption({
  active,
  title,
  description,
  icon,
  onClick,
}: {
  active: boolean;
  title: string;
  description: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "group flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-brand/45 bg-brand/8 text-foreground"
          : "border-border bg-surface text-muted-foreground hover:border-border-strong hover:bg-hover hover:text-foreground",
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={cn(
            "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors",
            active
              ? "border-brand/30 bg-brand/15 text-brand"
              : "border-border bg-surface-raised text-muted-foreground group-hover:text-foreground",
          )}
        >
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-foreground">{title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      {active ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-brand" aria-hidden />
      ) : (
        <span
          className="h-3.5 w-3.5 shrink-0 rounded-full border border-border-strong"
          aria-hidden
        />
      )}
    </button>
  );
}

function ProfileLinksCard({
  links,
  onEdit,
}: {
  links: TalentLink[];
  onEdit: (section: ProfileEditSection) => void;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Globe className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Profile links
          </p>
          {links.length > 0 && (
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
              {links.length}
            </span>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onEdit("links")}
          className="px-2 text-xs text-brand hover:bg-brand/8 hover:text-brand sm:h-7 max-sm:min-h-11"
        >
          <Settings2 className="h-3.5 w-3.5" aria-hidden />
          Manage
        </Button>
      </div>

      {links.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface-raised/40 p-3 space-y-2">
          <p className="text-xs text-muted-foreground">
            Add portfolio, showreel, or past-brand campaign URLs.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEdit("links")}
            className="w-full"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add link
          </Button>
        </div>
      ) : (
        <ul className="space-y-1.5 text-xs">
          {links.map((link) => {
            const href = safeHref(link.url);
            const subtitle =
              link.kind === "PAST_BRAND"
                ? "Brand campaign"
                : LINK_TYPE_LABEL[link.type];
            const body = (
              <>
                <div className="flex min-w-0 items-center gap-2.5">
                  <LinkKindBadge link={link} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {link.label || link.type}
                    </p>
                    <p className="text-xs text-muted-foreground">{subtitle}</p>
                  </div>
                </div>
                {href && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-brand group-hover:bg-brand/10">
                    Open
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </span>
                )}
              </>
            );
            return (
              <li key={link.id}>
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between gap-2.5 rounded-lg border border-border/70 bg-surface/60 px-2.5 py-2 transition-colors hover:border-border-strong hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {body}
                  </a>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-lg border border-border/70 bg-surface/60 px-2.5 py-2">
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function ProfileSidebar({
  profile,
  pending,
  mode,
  onModeChange,
  onEdit,
}: ProfileSidebarProps) {
  return (
    <aside className="space-y-4">
      <ProfileStrengthCard
        completeness={profile.completeness}
        pending={pending}
        onEdit={onEdit}
      />

      <div className="rounded-xl border border-border bg-card p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Profile modes
          </p>
          <span className="text-xs text-muted-foreground">Overview lens</span>
        </div>
        <div className="grid grid-cols-1 gap-2">
          <ProfileModeOption
            active={mode === "CREATOR"}
            title="Creator profile"
            description="Social reach, niches & rate card"
            icon={<Sparkles className="h-4 w-4" aria-hidden />}
            onClick={() => onModeChange("CREATOR")}
          />
          <ProfileModeOption
            active={mode === "CASTING"}
            title="Casting profile"
            description="Attributes, headshots & showreel"
            icon={<Film className="h-4 w-4" aria-hidden />}
            onClick={() => onModeChange("CASTING")}
          />
        </div>
      </div>

      <ProfileLinksCard links={profile.links} onEdit={onEdit} />
    </aside>
  );
}
