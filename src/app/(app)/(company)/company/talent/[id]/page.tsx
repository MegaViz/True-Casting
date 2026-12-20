"use client";

/**
 * Talent profile (company view): Creator / Casting tabs and media, save to
 * a shortlist, message about one of your live listings, report.
 */
import { useParams } from "next/navigation";
import { useState } from "react";
import { AddToShortlist } from "@/app/(app)/(company)/company/components/add-to-shortlist";
import { InviteTalentButton } from "@/app/(app)/(company)/company/components/invite-talent";
import { MessageTalentButton } from "@/app/(app)/(company)/company/components/message-talent";
import { TalentProfileView } from "@/app/(app)/(company)/company/components/talent-profile-view";
import { PageHeaderActions, PageTitle } from "@/components/common/page-parts";
import { ReportDialog } from "@/components/common/report-dialog";
import { TalentProfileSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { QueryState } from "@/components/ui/query-state";
import { useTalentProfile } from "@/services/talent";

export default function TalentProfilePage() {
  const { id } = useParams<{ id: string }>();
  const profile = useTalentProfile(id);
  const [reporting, setReporting] = useState(false);

  return (
    <QueryState query={profile} skeleton={<TalentProfileSkeleton />}>
      {(data) => {
        const name = data.stageName || data.displayName;
        const headerActions = (
          <>
            <AddToShortlist talentId={data.id} size="sm" />
            <InviteTalentButton talentId={data.id} talentName={name} />
            <MessageTalentButton talentId={data.id} talentName={name} />
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setReporting(true)}
            >
              Report
            </Button>
          </>
        );
        return (
          <div className="space-y-4">
            <PageHeaderActions>{headerActions}</PageHeaderActions>
            <PageTitle
              title={name}
              actions={
                <div className="flex flex-wrap gap-2 lg:hidden">
                  {headerActions}
                </div>
              }
            />
            <TalentProfileView profile={data} />

            <ReportDialog
              open={reporting}
              onOpenChange={setReporting}
              targetType="TALENT"
              targetId={data.id}
              subject={name}
            />
          </div>
        );
      }}
    </QueryState>
  );
}
