"use client";

/** Accounts this member blocked, with unblock (companies and talent). */
import { useState } from "react";
import { Section } from "@/components/common/page-parts";
import { CompactListSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorPanel } from "@/components/ui/query-state";
import { formatDate } from "@/lib/format";
import { useBlocks, useUnblockMember } from "@/services/safety";

export function BlockedAccounts() {
  const blocks = useBlocks();
  const unblock = useUnblockMember();
  const [target, setTarget] = useState<string | null>(null);
  return (
    <Section title="Blocked accounts">
      {blocks.isLoading ? (
        <CompactListSkeleton rows={2} />
      ) : blocks.error ? (
        <ErrorPanel error={blocks.error} onRetry={() => blocks.refetch()} />
      ) : blocks.data?.items.length ? (
        <ul className="divide-y divide-border">
          {blocks.data.items.map((block) => (
            <li
              key={block.memberId}
              className="flex items-center justify-between gap-3 py-2.5 text-sm"
            >
              <span>
                Blocked member{" "}
                <span className="text-muted-foreground">
                  · Since {formatDate(block.blockedAt)}
                </span>
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTarget(block.memberId)}
              >
                Unblock
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          compact
          illustration="people"
          title="No blocked accounts"
          description="People you block from a conversation appear here."
        />
      )}
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title="Unblock this member?"
        description="You will be able to see and contact each other again."
        confirmLabel="Unblock"
        loading={unblock.isPending}
        onConfirm={async () => {
          if (target) await unblock.mutateAsync(target);
          setTarget(null);
        }}
      />
    </Section>
  );
}
