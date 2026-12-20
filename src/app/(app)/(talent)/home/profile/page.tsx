"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { ProfileHero } from "@/app/(app)/(talent)/home/profile/components/profile-hero";
import {
  type ProfileEditSection,
  ProfileInlineEditor,
  resolveProfileSection,
} from "@/app/(app)/(talent)/home/profile/components/profile-inline-editor";
import {
  type ProfileMode,
  ProfileSidebar,
} from "@/app/(app)/(talent)/home/profile/components/profile-sidebar";
import {
  CastingOverviewPanel,
  CreatorOverviewPanel,
  PortfolioTabPanel,
  PreferencesTabPanel,
  RatesTabPanel,
} from "@/app/(app)/(talent)/home/profile/components/profile-tab-panels";
import { pendingCompletenessItems } from "@/app/(app)/(talent)/home/utils/talent-completeness";
import {
  AccountSection,
  AvailabilitySection,
  ChatPrivacySection,
  DataSection,
  NotificationSection,
  SessionsSection,
} from "@/components/common/account-settings";
import { BlockedAccounts } from "@/components/common/blocked-accounts";
import { ChatBackupSection } from "@/components/common/chat-backup-section";
import { SecuritySettings } from "@/components/common/security-settings";
import { ProfilePageSkeleton } from "@/components/common/skeletons";
import {
  Film,
  IndianRupee,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  User,
} from "@/components/ui/icons";
import { ErrorPanel } from "@/components/ui/query-state";
import { TabBar, type TabItem } from "@/components/ui/tab-bar";
import type {
  MediaView,
  OwnTalentProfile,
  RateSuggestions,
  TalentMediaItem,
} from "@/lib/api/types";
import { catalogLookups, useCatalog } from "@/services/catalog";
import {
  useRateSuggestions,
  useSaveAvailability,
  useTalentMe,
} from "@/services/talent-me";

type ProfileTab =
  | "OVERVIEW"
  | "PORTFOLIO"
  | "RATES"
  | "PREFERENCES"
  | "ACCOUNT"
  | "SECURITY"
  | "PRIVACY";

const TAB_PARAM_MAP: Record<string, ProfileTab> = {
  overview: "OVERVIEW",
  portfolio: "PORTFOLIO",
  rates: "RATES",
  preferences: "PREFERENCES",
  account: "ACCOUNT",
  security: "SECURITY",
  privacy: "PRIVACY",
};

const presentMedia = (items: TalentMediaItem[]): MediaView[] =>
  items.map((m) => m.media).filter((m): m is MediaView => Boolean(m));

function buildProfileTabs(portfolioCount: number): TabItem<ProfileTab>[] {
  return [
    {
      value: "OVERVIEW",
      label: "Overview",
      icon: <LayoutDashboard className="h-3.5 w-3.5" aria-hidden />,
    },
    {
      value: "PORTFOLIO",
      label: "Portfolio",
      icon: <Film className="h-3.5 w-3.5" aria-hidden />,
      count: portfolioCount > 0 ? portfolioCount : undefined,
    },
    {
      value: "RATES",
      label: "Rates",
      icon: <IndianRupee className="h-3.5 w-3.5" aria-hidden />,
    },
    {
      value: "PREFERENCES",
      label: "Preferences",
      icon: <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />,
    },
    {
      value: "ACCOUNT",
      label: "Account",
      icon: <User className="h-3.5 w-3.5" aria-hidden />,
    },
    {
      value: "SECURITY",
      label: "Security",
      icon: <ShieldCheck className="h-3.5 w-3.5" aria-hidden />,
    },
    {
      value: "PRIVACY",
      label: "Privacy & data",
      icon: <Lock className="h-3.5 w-3.5" aria-hidden />,
    },
  ];
}

function ProfileTabBody({
  tab,
  mode,
  profile,
  look,
  suggestions,
  availabilityPending,
  onToggleAvailability,
  onEdit,
  onTabChange,
}: {
  tab: ProfileTab;
  mode: ProfileMode;
  profile: OwnTalentProfile;
  look: ReturnType<typeof catalogLookups>;
  suggestions: RateSuggestions | undefined;
  availabilityPending: boolean;
  onToggleAvailability: (next: boolean) => void;
  onEdit: (section: ProfileEditSection) => void;
  onTabChange: (nextTab: ProfileTab) => void;
}) {
  const castingPhotos = presentMedia(profile.media.castingPhotos);
  const sampleReels = presentMedia(profile.media.sampleReels);
  const showreels = presentMedia(profile.media.showreel);
  const portfolioMedia = presentMedia(profile.media.portfolio);

  switch (tab) {
    case "OVERVIEW":
      return mode === "CREATOR" ? (
        <CreatorOverviewPanel
          profile={profile}
          look={look}
          onEdit={onEdit}
          onOpenRatesTab={() => onTabChange("RATES")}
        />
      ) : (
        <CastingOverviewPanel
          profile={profile}
          look={look}
          castingPhotos={castingPhotos}
          onEdit={onEdit}
        />
      );
    case "PORTFOLIO":
      return (
        <PortfolioTabPanel
          profile={profile}
          mode={mode}
          sampleReels={sampleReels}
          castingPhotos={castingPhotos}
          showreels={showreels}
          portfolioMedia={portfolioMedia}
          onEdit={onEdit}
        />
      );
    case "RATES":
      return (
        <RatesTabPanel
          profile={profile}
          look={look}
          suggestions={suggestions}
          onEdit={onEdit}
        />
      );
    case "PREFERENCES":
      return (
        <PreferencesTabPanel
          profile={profile}
          look={look}
          availabilityPending={availabilityPending}
          onToggleAvailability={onToggleAvailability}
          onEdit={onEdit}
        />
      );
    case "ACCOUNT":
      return (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <AccountSection />
          <NotificationSection />
        </div>
      );
    case "SECURITY":
      return (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <SecuritySettings />
          <SessionsSection />
        </div>
      );
    case "PRIVACY":
      return (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <div className="min-w-0 space-y-4">
            <AvailabilitySection />
            <ChatPrivacySection />
            <BlockedAccounts />
          </div>
          <div className="min-w-0 space-y-4">
            <ChatBackupSection />
            <DataSection />
          </div>
        </div>
      );
  }
}

function TalentProfileContent() {
  const searchParams = useSearchParams();
  const me = useTalentMe();
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const saveAvailability = useSaveAvailability();
  const [mode, setMode] = useState<ProfileMode>("CREATOR");
  const tabParam = searchParams.get("tab")?.toLowerCase() ?? "";
  const sectionParam = searchParams.get("section");
  const [tab, setTab] = useState<ProfileTab>(
    TAB_PARAM_MAP[tabParam] ?? "OVERVIEW",
  );
  const [editing, setEditing] = useState<ProfileEditSection | null>(() =>
    resolveProfileSection(sectionParam, "CREATOR"),
  );
  const suggestions = useRateSuggestions(tab === "RATES");
  const editorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const nextTab = TAB_PARAM_MAP[tabParam];
    if (nextTab) setTab(nextTab);
  }, [tabParam]);

  useEffect(() => {
    const nextSection = resolveProfileSection(sectionParam, mode);
    if (nextSection) setEditing(nextSection);
  }, [sectionParam, mode]);

  useEffect(() => {
    if (!editing) return;
    editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [editing]);

  if (me.isLoading) return <ProfilePageSkeleton />;
  if (me.error || !me.data) {
    return <ErrorPanel error={me.error} onRetry={() => me.refetch()} />;
  }

  const profile = me.data;
  const displayName = profile.stageName || profile.displayName;
  const cityLabel = look.city(profile.cityId) || "Add city";
  const languagesLabel =
    profile.languageCodes.length > 0
      ? profile.languageCodes.map(look.language).slice(0, 3).join(", ")
      : "Add languages";

  const portfolioCount =
    presentMedia(profile.media.sampleReels).length +
    presentMedia(profile.media.castingPhotos).length +
    presentMedia(profile.media.showreel).length +
    presentMedia(profile.media.portfolio).length +
    (profile.creator?.sampleReelUrls.length ?? 0) +
    (profile.casting?.showreelUrl ? 1 : 0);

  return (
    <div className="space-y-6">
      <ProfileHero
        profile={profile}
        displayName={displayName}
        cityLabel={cityLabel}
        languagesLabel={languagesLabel}
        categoryLabels={profile.categoryCodes.map((code) => ({
          code,
          label: look.category(code),
        }))}
        availabilityPending={saveAvailability.isPending}
        onToggleAvailability={(openToOpportunities) =>
          saveAvailability.mutate({ openToOpportunities })
        }
        onEdit={(section) =>
          setEditing((cur) => (cur === section ? null : section))
        }
      />

      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <ProfileSidebar
          profile={profile}
          pending={pendingCompletenessItems(profile)}
          mode={mode}
          onModeChange={(nextMode) => {
            setMode(nextMode);
            if (tab !== "OVERVIEW") setTab("OVERVIEW");
          }}
          onEdit={setEditing}
        />

        <div className="min-w-0 space-y-5">
          <div className="border-b border-border pb-3">
            <TabBar
              items={buildProfileTabs(portfolioCount)}
              value={tab}
              onChange={setTab}
              label="Profile sections"
              variant="pill"
              size="md"
            />
          </div>

          {editing && (
            <div ref={editorRef} className="scroll-mt-20">
              <ProfileInlineEditor
                section={editing}
                profile={profile}
                catalog={catalog.data}
                onClose={() => setEditing(null)}
              />
            </div>
          )}

          <ProfileTabBody
            tab={tab}
            mode={mode}
            profile={profile}
            look={look}
            suggestions={suggestions.data}
            availabilityPending={saveAvailability.isPending}
            onToggleAvailability={(openToOpportunities) =>
              saveAvailability.mutate({ openToOpportunities })
            }
            onEdit={setEditing}
            onTabChange={setTab}
          />
        </div>
      </div>
    </div>
  );
}

export default function TalentProfilePage() {
  return (
    <Suspense fallback={<ProfilePageSkeleton />}>
      <TalentProfileContent />
    </Suspense>
  );
}
