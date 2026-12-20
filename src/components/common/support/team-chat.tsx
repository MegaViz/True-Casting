"use client";

import type { Route } from "next";
import Link from "next/link";
import { SupportConversation } from "@/components/common/support/support-conversation";
import { RightDrawer, RightDrawerContent } from "@/components/ui/drawer";
import {
  ArrowLeft,
  BadgeCheck,
  MessageSquare,
  Shield,
} from "@/components/ui/icons";
import { NameAvatar } from "@/components/ui/name-avatar";
import { ErrorPanel } from "@/components/ui/query-state";
import {
  useMarkSupportRead,
  useSendSupportMessage,
  useTeamMessages,
} from "@/services/support";

export function TeamIdentity() {
  return (
    <div className="inline-flex min-w-0 items-center gap-1 text-sm font-semibold">
      <span className="truncate">Team Broadcasting</span>
      <BadgeCheck
        className="size-4 shrink-0 text-blue-600 dark:text-blue-400"
        aria-hidden
      />
      <span className="sr-only">Verified team</span>
    </div>
  );
}

export function TeamAvatar() {
  return (
    <div className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground">
      <MessageSquare className="size-5" aria-hidden />
    </div>
  );
}

function Messages({ id, staff = false }: { id: string; staff?: boolean }) {
  const history = useTeamMessages(id, staff);
  const send = useSendSupportMessage(id, staff, true);
  const read = useMarkSupportRead(id, staff);
  if (history.isPending)
    return (
      <p role="status" className="p-5 text-sm">
        Loading messages…
      </p>
    );
  if (history.isError && !history.data)
    return (
      <ErrorPanel error={history.error} onRetry={() => history.refetch()} />
    );
  return (
    <SupportConversation
      embedded
      messages={history.messages}
      mine={staff ? "staff" : "member"}
      hasOlder={history.hasNextPage}
      loadingOlder={history.isFetchingNextPage}
      onLoadOlder={() => history.fetchNextPage()}
      onSend={send.mutateAsync}
      onSeen={read.mutate}
      placeholder={staff ? "Write to this member…" : "Reply to the team…"}
    />
  );
}

export function TeamThread({ id, base }: { id?: string; base: string }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-border bg-card p-4">
        <Link
          href={base as Route}
          aria-label="Back to messages"
          className="lg:hidden"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <TeamAvatar />
        <div>
          <TeamIdentity />
          <p className="text-xs text-muted-foreground">
            Private conversation with our team
          </p>
        </div>
      </header>
      {id ? (
        <Messages key={id} id={id} />
      ) : (
        <p className="p-5 text-sm text-muted-foreground">
          No team conversation available.
        </p>
      )}
    </div>
  );
}

export function MemberChatDrawer({
  member,
  onClose,
}: {
  member: { id: string; name: string };
  onClose: () => void;
}) {
  return (
    <RightDrawer
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <RightDrawerContent
        aria-label={`Message ${member.name}`}
        title={`Message ${member.name}`}
        brandLabel="ADMIN CHAT"
      >
        <div className="flex h-full min-h-0 flex-col gap-4">
          <div className="flex items-center gap-3">
            <NameAvatar name={member.name} size="lg" />
            <div className="min-w-0">
              <h2 className="truncate font-display text-xl font-bold">
                {member.name}
              </h2>
              <p className="text-xs text-muted-foreground">
                Private member chat
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
            <Shield className="size-4 shrink-0" aria-hidden />
            You’re messaging as Team Broadcasting. Staff activity is logged.
          </div>
          <Messages key={member.id} id={member.id} staff />
        </div>
      </RightDrawerContent>
    </RightDrawer>
  );
}
