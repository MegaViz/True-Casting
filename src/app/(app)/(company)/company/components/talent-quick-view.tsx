"use client";

/** Talent profile at a glance, opened from a search card. */
import type { Route } from "next";
import Link from "next/link";
import { AddToShortlist } from "@/app/(app)/(company)/company/components/add-to-shortlist";
import { InviteTalentButton } from "@/app/(app)/(company)/company/components/invite-talent";
import { MessageTalentButton } from "@/app/(app)/(company)/company/components/message-talent";
import { TalentHeader } from "@/app/(app)/(company)/company/components/talent-profile-view";
import { DefinitionList } from "@/components/common/page-parts";
import { TalentProfileSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { QueryState } from "@/components/ui/query-state";
import { Pill } from "@/components/ui/status-badge";
import { formatCount, formatPaise, humanize } from "@/lib/format";
import { catalogLookups, useCatalog } from "@/services/catalog";
import { useTalentProfile } from "@/services/talent";

export function TalentQuickView({
  talentId,
  onClose,
  shortlisted = false,
}: {
  talentId: string;
  onClose: () => void;
  /** The talent is on one of the company's shortlists. */
  shortlisted?: boolean;
}) {
  const profile = useTalentProfile(talentId);
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Quick view</DialogTitle>
          <DialogDescription className="sr-only">
            Summary of the talent profile
          </DialogDescription>
        </DialogHeader>
        <QueryState query={profile} skeleton={<TalentProfileSkeleton />}>
          {(data) => {
            const name = data.stageName || data.displayName;
            const engagement = data.social.find(
              (s) => s.engagementRate !== null,
            )?.engagementRate;
            return (
              <div className="space-y-4 px-2">
                <TalentHeader profile={data} />
                {shortlisted && <Pill tone="info">Shortlisted</Pill>}
                {data.bio && (
                  <p className="whitespace-pre-line text-sm">{data.bio}</p>
                )}
                <DefinitionList
                  className="rounded-lg border border-border/70 bg-surface-raised/40 p-3"
                  items={[
                    {
                      label: "Languages",
                      value:
                        data.languageCodes.map(look.language).join(", ") || "—",
                    },
                    { label: "City", value: look.city(data.cityId) || "—" },
                    {
                      label: "Followers",
                      value: formatCount(data.followersTotal),
                    },
                    {
                      label: "Engagement",
                      value: engagement != null ? `${engagement}%` : "—",
                    },
                    ...(data.creator?.rateCard ?? []).map((rate) => ({
                      label: humanize(rate.deliverable),
                      value: formatPaise(rate.pricePaise),
                    })),
                    {
                      label: "Day rate",
                      value: formatPaise(data.dayRatePaise),
                    },
                  ]}
                />
                <DialogFooter>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button size="sm" variant="ghost" asChild>
                      <Link href={`/company/talent/${data.id}` as Route}>
                        Full profile
                      </Link>
                    </Button>
                    <AddToShortlist talentId={data.id} />
                    <InviteTalentButton talentId={data.id} talentName={name} />
                    <MessageTalentButton talentId={data.id} talentName={name} />
                  </div>
                </DialogFooter>
              </div>
            );
          }}
        </QueryState>
      </DialogContent>
    </Dialog>
  );
}
