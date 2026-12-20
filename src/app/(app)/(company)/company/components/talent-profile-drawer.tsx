"use client";

import Link from "next/link";
import { useState } from "react";
import { AddToShortlist } from "@/app/(app)/(company)/company/components/add-to-shortlist";
import { InviteTalentButton } from "@/app/(app)/(company)/company/components/invite-talent";
import { MessageTalentButton } from "@/app/(app)/(company)/company/components/message-talent";
import { TalentProfileView } from "@/app/(app)/(company)/company/components/talent-profile-view";
import { ReportDialog } from "@/components/common/report-dialog";
import { TalentProfileSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { RightDrawer, RightDrawerContent } from "@/components/ui/drawer";
import { ExternalLink, Flag } from "@/components/ui/icons";
import { ErrorPanel } from "@/components/ui/query-state";
import { useTalentProfile } from "@/services/talent";

export function TalentProfileDrawer({
  talentId,
  open,
  onOpenChange,
}: {
  talentId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const profile = useTalentProfile(open && talentId ? talentId : undefined);
  const [reporting, setReporting] = useState(false);

  const data = profile.data;
  const name = data ? data.stageName || data.displayName : "Talent profile";

  return (
    <RightDrawer open={open} onOpenChange={onOpenChange}>
      <RightDrawerContent
        title={name}
        brandLabel="TRUE CASTING"
        size="xl"
        className="sm:max-w-[760px]"
        topRight={
          data ? (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                title="Open full profile"
                aria-label="Open full profile"
                asChild
              >
                <Link href={`/company/talent/${data.id}`}>
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title="Report talent"
                aria-label="Report talent"
                onClick={() => setReporting(true)}
              >
                <Flag className="h-3.5 w-3.5 text-muted-foreground" />
              </Button>
            </div>
          ) : null
        }
        footer={
          data ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AddToShortlist talentId={data.id} size="sm" />
                <InviteTalentButton talentId={data.id} talentName={name} />
              </div>
              <MessageTalentButton talentId={data.id} talentName={name} />
            </div>
          ) : undefined
        }
      >
        {profile.isLoading ? (
          <TalentProfileSkeleton />
        ) : profile.error || !data ? (
          <ErrorPanel error={profile.error} onRetry={() => profile.refetch()} />
        ) : (
          <TalentProfileView profile={data} />
        )}
      </RightDrawerContent>

      {reporting && data && (
        <ReportDialog
          open
          onOpenChange={setReporting}
          targetType="TALENT"
          targetId={data.id}
          subject={name}
        />
      )}
    </RightDrawer>
  );
}
