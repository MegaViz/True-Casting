"use client";

/** Shortlist and Decline for one applicant row. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Applicant } from "@/lib/api/types";
import {
  useApplicationDecision,
  useDeclineApplication,
} from "@/services/applications";

export function ApplicantActions({ applicant }: { applicant: Applicant }) {
  const shortlist = useApplicationDecision(applicant.id, "shortlist");
  const decline = useDeclineApplication(applicant.id);
  const [confirming, setConfirming] = useState(false);
  const busy = shortlist.isPending || decline.isPending;
  if (applicant.status !== "APPLIED" && applicant.status !== "SHORTLISTED")
    return null;
  const name = applicant.talent.displayName;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: keeps row navigation from firing
    <div
      className="flex justify-end gap-2"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {applicant.status === "APPLIED" && (
        <Button
          size="sm"
          variant="outline"
          loading={shortlist.isPending}
          disabled={busy}
          aria-label={`Shortlist ${name}`}
          onClick={() => shortlist.mutate()}
        >
          Shortlist
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        aria-label={`Decline ${name}`}
        onClick={() => setConfirming(true)}
      >
        Decline
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Decline ${name}?`}
        description="They are told that this application was not taken forward."
        confirmLabel="Decline"
        destructive
        loading={decline.isPending}
        onConfirm={async () => {
          await decline.mutateAsync(undefined);
          setConfirming(false);
        }}
      />
    </div>
  );
}
