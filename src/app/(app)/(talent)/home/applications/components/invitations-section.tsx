"use client";

/** Invitations from companies: post, message, View, Accept, Decline. Hidden when there are none open. */
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Section } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorPanel } from "@/components/ui/query-state";
import { Pill } from "@/components/ui/status-badge";
import { errorMessage } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import {
  type MyInvitation,
  useInvitationAction,
  useMyInvitations,
} from "@/services/invitations";

function InvitationRow({ invitation }: { invitation: MyInvitation }) {
  const router = useRouter();
  const act = useInvitationAction(invitation.id);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const listing = invitation.listing;
  const run = async (action: "accept" | "decline"): Promise<boolean> => {
    setError(null);
    try {
      const result = await act.mutateAsync(action);
      if (action === "accept" && result.threadId)
        router.push(`/home/chat/${result.threadId}` as Route);
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  };
  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">
            {listing?.title ?? "Post removed"}
          </p>
          <p className="text-xs text-muted-foreground">
            {listing?.company.name}
            {listing?.company.verified ? " · Verified" : ""} · Expires{" "}
            {formatDate(invitation.expiresAt)}
          </p>
        </div>
        <Pill tone="info">Invited</Pill>
      </div>
      {invitation.message && (
        <p className="whitespace-pre-line rounded-md bg-muted px-3 py-2 text-sm">
          {invitation.message}
        </p>
      )}
      {error && !confirming && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {listing && (
          <Button size="sm" variant="ghost" asChild>
            <Link href={`/home/listing/${listing.id}` as Route}>View</Link>
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          disabled={act.isPending}
          onClick={() => {
            setError(null);
            setConfirming(true);
          }}
        >
          Decline
        </Button>
        <Button
          size="sm"
          disabled={act.isPending}
          onClick={() => void run("accept")}
        >
          Accept
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={(next) => {
          if (!next) setError(null);
          setConfirming(next);
        }}
        title="Decline invitation?"
        description={`Declining “${listing?.title ?? "this invitation"}” will notify the company and cannot be undone.`}
        confirmLabel="Decline"
        destructive
        loading={act.isPending}
        onConfirm={async () => {
          if (await run("decline")) setConfirming(false);
        }}
      >
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </ConfirmDialog>
    </li>
  );
}

export function InvitationsSection() {
  const invitations = useMyInvitations();
  const open = invitations.items.filter(
    (i) => i.status === "PENDING" && Date.parse(i.expiresAt) > Date.now(),
  );
  if (invitations.isLoading)
    return (
      <Section title="Invitations">
        <p role="status" className="text-sm text-muted-foreground">
          Loading invitations…
        </p>
      </Section>
    );
  if (invitations.error)
    return (
      <Section title="Invitations">
        <ErrorPanel
          error={invitations.error}
          onRetry={() => invitations.refetch()}
        />
      </Section>
    );
  if (open.length === 0 && !invitations.hasNextPage) return null;
  return (
    <Section
      title="Invitations"
      description="Companies that want to work with you."
    >
      <ul className="divide-y divide-border">
        {open.map((invitation) => (
          <InvitationRow key={invitation.id} invitation={invitation} />
        ))}
      </ul>
      {invitations.hasNextPage && (
        <Button
          size="sm"
          variant="ghost"
          disabled={invitations.isFetchingNextPage}
          onClick={() => invitations.fetchNextPage()}
        >
          Show more
        </Button>
      )}
    </Section>
  );
}
