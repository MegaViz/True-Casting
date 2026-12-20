"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { ProfileEditSection } from "@/app/(app)/(talent)/home/profile/components/profile-inline-editor";
import { VerifiedTick } from "@/components/common/verified-tick";
import { Button } from "@/components/ui/button";
import {
  ArrowUpRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  MapPin,
  Pencil,
  Plus,
  ShieldCheck,
} from "@/components/ui/icons";
import { MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import type { OwnTalentProfile } from "@/lib/api/types";
import { profilePath, profileUrl } from "@/lib/profile-urls";
import { showErrorToast, showSuccessToast } from "@/lib/toast/toast-api";
import { cn } from "@/lib/utils";

interface ProfileHeroProps {
  profile: OwnTalentProfile;
  displayName: string;
  cityLabel: string;
  languagesLabel: string;
  categoryLabels: { code: string; label: string }[];
  availabilityPending: boolean;
  onToggleAvailability: (next: boolean) => void;
  onEdit: (section: ProfileEditSection) => void;
}

function HeroAvailabilityBadge({
  profile,
  pending,
  onToggle,
}: {
  profile: OwnTalentProfile;
  pending: boolean;
  onToggle: (next: boolean) => void;
}) {
  if (profile.visibility !== "VISIBLE") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-400/15 px-2.5 py-0.5 text-xs font-medium text-amber-200">
        <EyeOff className="h-3 w-3" aria-hidden />
        {profile.visibility === "HIDDEN_PENDING_CONSENT"
          ? "Pending guardian consent"
          : "Hidden from search"}
      </span>
    );
  }

  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={profile.openToOpportunities}
      onClick={() => onToggle(!profile.openToOpportunities)}
      title="Toggle whether you appear as open to opportunities"
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-2.5 py-0.5 sm:min-h-0 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
        profile.openToOpportunities
          ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
          : "border-white/15 bg-white/8 text-white/75 hover:bg-white/15 hover:text-white",
      )}
    >
      {profile.openToOpportunities ? (
        <Eye className="h-3 w-3 text-emerald-300" aria-hidden />
      ) : (
        <EyeOff className="h-3 w-3 text-white/60" aria-hidden />
      )}
      <span>
        {profile.openToOpportunities ? "Open to work" : "Availability paused"}
      </span>
    </button>
  );
}

function HeroAvatar({
  profile,
  displayName,
  onEdit,
}: {
  profile: OwnTalentProfile;
  displayName: string;
  onEdit: (section: ProfileEditSection) => void;
}) {
  return (
    <div className="relative shrink-0">
      {profile.profilePhoto?.url ? (
        <MediaPreview
          media={profile.profilePhoto}
          variant="w320"
          className="h-20 w-20 rounded-2xl border border-white/15 object-cover"
          alt={displayName}
        />
      ) : (
        <NameAvatar
          name={displayName}
          size="lg"
          className="h-20 w-20 rounded-2xl border border-white/15 text-xl"
        />
      )}
      <button
        type="button"
        onClick={() => onEdit("basic")}
        aria-label="Update profile photo and basic details"
        title="Update profile photo"
        className="absolute -right-1.5 -bottom-1.5 inline-flex h-11 w-11 items-center justify-center rounded-full sm:h-7 sm:w-7 border border-white/20 bg-[#1a1621] text-white/90 transition-colors hover:bg-brand hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}

export function ProfileHero({
  profile,
  displayName,
  cityLabel,
  languagesLabel,
  categoryLabels,
  availabilityPending,
  onToggleAvailability,
  onEdit,
}: ProfileHeroProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopyPublicUrl = async () => {
    if (!profile.handle) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${profilePath("talent", profile.handle)}`
        : profileUrl("talent", profile.handle);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      showSuccessToast("Public profile link copied");
    } catch (error) {
      showErrorToast(error);
    }
  };

  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#111114] p-5 text-white sm:p-7">
      <div
        className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-brand/20 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-16 h-52 w-52 rounded-full bg-amber-400/10 blur-3xl"
        aria-hidden
      />

      <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div className="flex items-start gap-4 sm:items-center">
          <HeroAvatar
            profile={profile}
            displayName={displayName}
            onEdit={onEdit}
          />

          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {displayName}
              </h1>

              {profile.kycStatus === "APPROVED" ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-emerald-300">
                  <VerifiedTick />
                  Verified
                </span>
              ) : (
                <StatusBadge status={profile.kycStatus} />
              )}

              <HeroAvailabilityBadge
                profile={profile}
                pending={availabilityPending}
                onToggle={onToggleAvailability}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {categoryLabels.map((cat) => (
                <span
                  key={cat.code}
                  className="rounded-full border border-white/10 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white/90"
                >
                  {cat.label}
                </span>
              ))}
              <button
                type="button"
                onClick={() => onEdit("roles")}
                className="inline-flex min-h-11 items-center gap-1 rounded-full border border-dashed sm:min-h-0 border-white/20 px-2.5 py-0.5 text-xs font-medium text-white/75 transition-colors hover:border-white/40 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {categoryLabels.length > 0 ? (
                  <>
                    <Pencil className="h-2.5 w-2.5" aria-hidden />
                    Edit roles
                  </>
                ) : (
                  <>
                    <Plus className="h-3 w-3" aria-hidden />
                    Add roles
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-white/75">
              <span className="inline-flex items-center gap-1.5">
                <span className="font-medium text-white/95">
                  @{profile.handle}
                </span>
                <button
                  type="button"
                  onClick={() => onEdit("handle")}
                  className="inline-flex min-h-11 items-center gap-1 rounded-md border border-white/15 sm:min-h-0 bg-white/5 px-2 py-0.5 text-xs font-medium text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Pencil className="h-2.5 w-2.5" aria-hidden />
                  Change handle
                </button>
              </span>

              <button
                type="button"
                onClick={() => onEdit("basic")}
                className="inline-flex min-h-11 items-center gap-1 text-white/75 transition-colors sm:min-h-0 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <MapPin className="h-3.5 w-3.5 text-white/55" aria-hidden />
                <span>{cityLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => onEdit("basic")}
                className="inline-flex min-h-11 items-center gap-1 text-white/75 transition-colors sm:min-h-0 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Globe className="h-3.5 w-3.5 text-white/55" aria-hidden />
                <span>{languagesLabel}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {profile.kycStatus !== "APPROVED" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onEdit("kyc")}
              className="border-white/20 bg-white/8 text-white hover:bg-white/15 hover:text-white"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              Verify ID
            </Button>
          )}
          {profile.handle && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopyPublicUrl}
                className="border-white/20 bg-white/8 text-white hover:bg-white/15 hover:text-white"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden />
                )}
                {copied ? "Copied" : "Copy link"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="border-white/20 bg-white/8 text-white hover:bg-white/15 hover:text-white"
              >
                <Link href={`/@${profile.handle}` as Route}>
                  Public page
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </Button>
            </>
          )}
          <Button
            size="sm"
            onClick={() => onEdit("basic")}
            className="border-0"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Edit profile
          </Button>
        </div>
      </div>
    </section>
  );
}
