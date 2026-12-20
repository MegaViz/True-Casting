"use client";

import {
  BasicStep,
  CastingStep,
  CreatorStep,
  INFLUENCER,
  KycStep,
  OpenToStep,
  RatesStep,
  RolesStep,
  type StepProps,
} from "@/app/(app)/(talent)/home/components/setup-steps";
import { ExtraSocialAdder } from "@/app/(app)/(talent)/home/profile/components/extra-social-adder";
import { HandleEditor } from "@/components/common/handle-editor";
import { Section } from "@/components/common/page-parts";
import { LinksEditor } from "@/components/common/profile-links";
import { Button } from "@/components/ui/button";
import { X } from "@/components/ui/icons";
import type { OwnTalentProfile } from "@/lib/api/types";

export type ProfileEditSection =
  | "basic"
  | "roles"
  | "open-to"
  | "creator"
  | "casting"
  | "rates"
  | "kyc"
  | "links"
  | "handle";

const LABELS: Record<ProfileEditSection, string> = {
  basic: "Personal details",
  roles: "Roles & categories",
  "open-to": "Open to collaborations",
  creator: "Creator profile & media",
  casting: "Casting profile & media",
  rates: "Rates",
  kyc: "Identity verification",
  links: "Profile & social links",
  handle: "Public profile handle",
};

type StepKey = Exclude<ProfileEditSection, "links" | "handle">;

const STEP_COMPONENTS: Record<StepKey, (props: StepProps) => React.ReactNode> =
  {
    basic: BasicStep,
    roles: RolesStep,
    "open-to": OpenToStep,
    creator: CreatorStep,
    casting: CastingStep,
    rates: RatesStep,
    kyc: KycStep,
  };

export function resolveProfileSection(
  raw: string | null,
  mode: "CREATOR" | "CASTING",
): ProfileEditSection | null {
  if (!raw) return null;
  if (raw === "categories") return "roles";
  if (raw === "interests") return "open-to";
  if (raw === "media") return mode === "CASTING" ? "casting" : "creator";
  if (raw in LABELS) return raw as ProfileEditSection;
  return null;
}

export function ProfileInlineEditor({
  section,
  profile,
  catalog,
  onClose,
}: {
  section: ProfileEditSection;
  profile: OwnTalentProfile;
  catalog: StepProps["catalog"] | undefined;
  onClose: () => void;
}) {
  const creator = profile.categoryCodes.includes(INFLUENCER);
  const StepComponent =
    section !== "links" && section !== "handle"
      ? STEP_COMPONENTS[section]
      : null;

  return (
    <Section
      title={`Editing: ${LABELS[section]}`}
      className="border-brand/40 ring-2 ring-brand/15"
      actions={
        <Button size="sm" variant="ghost" onClick={onClose}>
          <X className="h-3.5 w-3.5" aria-hidden />
          Close
        </Button>
      }
    >
      {StepComponent && catalog && (
        <StepComponent
          profile={profile}
          catalog={catalog}
          submitLabel="Save changes"
          onDone={onClose}
          onCancel={onClose}
        />
      )}

      {section === "handle" && (
        <HandleEditor
          kind="talent"
          handle={profile.handle}
          nextChangeAt={profile.nextHandleChangeAt}
          suggestFrom={profile.stageName || profile.displayName}
        />
      )}

      {section === "links" && (
        <div className="space-y-4">
          <div className="rounded-lg border border-border/80 bg-surface-raised/40 p-3.5">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Add social profile (X / Twitter, LinkedIn, TikTok, Threads &amp;
              more)
            </p>
            <ExtraSocialAdder links={profile.links} />
          </div>
          <div
            className={creator ? "grid gap-3.5 md:grid-cols-2" : "grid gap-3.5"}
          >
            <LinksEditor kind="PORTFOLIO" links={profile.links} excludeSocial />
            {creator && <LinksEditor kind="PAST_BRAND" links={profile.links} />}
          </div>
        </div>
      )}
    </Section>
  );
}
