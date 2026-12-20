"use client";

import { length } from "@truecasting/validation";
/** Member support pages (talent and company): conversations, a new one, and the appeal form. */
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useId, useState } from "react";
import {
  PageHeaderActions,
  PageTitle,
  Section,
} from "@/components/common/page-parts";
import { SupportConversation } from "@/components/common/support/support-conversation";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryState } from "@/components/ui/query-state";
import { OptionSelect } from "@/components/ui/select";
import { Pill } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { newId } from "@/lib/api/client";
import { errorMessage, isApiError } from "@/lib/api/errors";
import { formatRelative } from "@/lib/format";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import {
  SUPPORT_CATEGORIES,
  type SupportCategory,
  type SupportStatus,
  useMarkSupportRead,
  useOpenSupportThread,
  useSendSupportMessage,
  useSupportMessages,
  useSupportThread,
  useSupportThreads,
} from "@/services/support";

export const SUPPORT_STATUS: Record<
  SupportStatus,
  { label: string; tone: "info" | "warning" | "success" }
> = {
  OPEN: { label: "Waiting for our team", tone: "info" },
  WAITING_USER: { label: "Replied", tone: "warning" },
  RESOLVED: { label: "Resolved", tone: "success" },
};

/** Subject, category and first message; also used for appeals. */
export function NewSupportForm({
  appeal = false,
  onOpened,
}: {
  appeal?: boolean;
  onOpened: (threadId: string) => void;
}) {
  const id = useId();
  const open = useOpenSupportThread();
  const [category, setCategory] = useState<SupportCategory>(
    appeal ? "APPEAL" : "ACCOUNT",
  );
  const [subject, setSubject] = useState(appeal ? "Appeal my suspension" : "");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const form = useFieldErrors(
    {
      subject: {
        label: "Subject",
        required: true,
        rules: [length("Subject", { min: 3, max: 120 })],
      },
      text: {
        label: "Message",
        required: true,
        rules: [length("Message", { max: 4000 })],
      },
    },
    { subject, text },
  );
  return (
    <form
      className="space-y-3"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        setError(null);
        if (!form.validate()) return;
        try {
          const thread = await open.mutateAsync({
            category,
            subject: subject.trim(),
            text,
            clientMsgId: newId(),
          });
          onOpened(thread.id);
        } catch (e) {
          if (!(isApiError(e) && form.setServerErrors(e.fieldErrors)))
            setError(errorMessage(e));
        }
      }}
    >
      {!appeal && (
        <div className="space-y-1">
          <Label htmlFor={`${id}-category`} className="text-sm" required>
            Topic
          </Label>
          <OptionSelect
            id={`${id}-category`}
            value={category}
            onValueChange={(value) => setCategory(value as SupportCategory)}
            options={SUPPORT_CATEGORIES}
            aria-label="Topic"
          />
        </div>
      )}
      <div className="space-y-1">
        <Label htmlFor={`${id}-subject`} className="text-sm" required>
          Subject
        </Label>
        <Input
          id={`${id}-subject`}
          value={subject}
          maxLength={120}
          onChange={(e) => setSubject(e.target.value)}
          {...form.field("subject")}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-text`} className="text-sm" required>
          {appeal ? "Why should we lift the suspension?" : "Message"}
        </Label>
        <Textarea
          id={`${id}-text`}
          rows={5}
          maxLength={4000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          {...form.field("text")}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={open.isPending}>
          {open.isPending
            ? "Sending…"
            : appeal
              ? "Send appeal"
              : "Start conversation"}
        </Button>
      </div>
    </form>
  );
}

export function SupportInboxView({ base }: { base: "/home" | "/company" }) {
  const router = useRouter();
  const threads = useSupportThreads();
  const [composing, setComposing] = useState(false);
  return (
    <div className="space-y-4">
      <PageTitle
        title="Support"
        description="Write to the True Casting team. We reply here and notify you."
        actions={
          !composing && (
            <Button size="sm" onClick={() => setComposing(true)}>
              New conversation
            </Button>
          )
        }
      />
      {composing && (
        <Section
          title="New conversation"
          actions={
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setComposing(false)}
            >
              Cancel
            </Button>
          }
        >
          <NewSupportForm
            onOpened={(threadId) =>
              router.push(`${base}/support/${threadId}` as Route)
            }
          />
        </Section>
      )}
      <QueryState query={threads}>
        {() =>
          threads.items.length === 0 ? (
            <Section>
              <p className="text-sm text-muted-foreground">
                No conversations yet. Start one and our team will reply here.
              </p>
            </Section>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card">
              {threads.items.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`${base}/support/${t.id}` as Route}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-hover/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{t.subject}</p>
                      <p className="text-xs text-muted-foreground">
                        {SUPPORT_CATEGORIES.find((c) => c.value === t.category)
                          ?.label ?? "Appeal"}{" "}
                        · {formatRelative(t.lastMessageAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {t.unread > 0 && (
                        <Pill tone="danger">{t.unread} new</Pill>
                      )}
                      <Pill tone={SUPPORT_STATUS[t.status].tone}>
                        {SUPPORT_STATUS[t.status].label}
                      </Pill>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )
        }
      </QueryState>
      {threads.hasNextPage && (
        <div className="flex justify-end">
          <Button
            variant="outline"
            disabled={threads.isFetchingNextPage}
            onClick={() => threads.fetchNextPage()}
          >
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}

export function SupportThreadView({
  id,
  base,
}: {
  id: string;
  base?: "/home" | "/company";
}) {
  const thread = useSupportThread(id);
  const messages = useSupportMessages(id);
  const send = useSendSupportMessage(id);
  const markRead = useMarkSupportRead(id);
  const { mutate } = markRead;
  const onSeen = useCallback(() => mutate(), [mutate]);
  const backAction = base ? (
    <Button size="sm" variant="ghost" asChild>
      <Link href={`${base}/support` as Route}>
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All conversations
      </Link>
    </Button>
  ) : null;
  return (
    <div className="space-y-4">
      {backAction && <PageHeaderActions>{backAction}</PageHeaderActions>}
      <QueryState query={thread}>
        {(t) => (
          <>
            <PageTitle
              title={t.subject}
              meta={
                <Pill tone={SUPPORT_STATUS[t.status].tone}>
                  {SUPPORT_STATUS[t.status].label}
                </Pill>
              }
              description={
                t.status === "RESOLVED"
                  ? "This conversation is resolved. Writing again reopens it."
                  : undefined
              }
              actions={
                backAction ? (
                  <div className="flex justify-end lg:hidden">{backAction}</div>
                ) : undefined
              }
            />
            <SupportConversation
              mine="member"
              messages={messages.messages}
              hasOlder={Boolean(messages.hasNextPage)}
              loadingOlder={messages.isFetchingNextPage}
              onLoadOlder={() => messages.fetchNextPage()}
              onSend={(input) => send.mutateAsync(input)}
              onSeen={onSeen}
            />
          </>
        )}
      </QueryState>
    </div>
  );
}
