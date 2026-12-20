"use client";

/**
 * One support conversation: messages as plain text (never HTML), older pages
 * on demand, and a composer whose unsent messages show sending, failed and
 * retry states. Shared by the member pages and the admin inbox.
 */
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { newId } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { SupportMessage } from "@/services/support";

const MAX = 4000;

interface Outgoing {
  clientMsgId: string;
  text: string;
  state: "sending" | "failed";
  error?: string;
}

export function SupportConversation({
  messages,
  mine,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  onSend,
  onSeen,
  disabled,
  embedded = false,
  placeholder = "Write a message…",
}: {
  messages: SupportMessage[];
  /** Which side the viewer is on. */
  mine: "staff" | "member";
  hasOlder: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onSend: (input: { text: string; clientMsgId: string }) => Promise<unknown>;
  /** Called when new messages from the other side are on screen. */
  onSeen?: () => void;
  disabled?: string;
  embedded?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const last = messages.at(-1)?.id;
  const seen = useRef<string | undefined>(undefined);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
    if (last && last !== seen.current) {
      seen.current = last;
      onSeen?.();
    }
  }, [last, onSeen]);

  // A sent message is shown once the server copy arrives.
  const delivered = new Set(messages.map((m) => m.clientMsgId));
  const pending = outgoing.filter((o) => !delivered.has(o.clientMsgId));

  const send = async (item: Outgoing) => {
    setOutgoing((all) => [
      ...all.filter((o) => o.clientMsgId !== item.clientMsgId),
      { ...item, state: "sending", error: undefined },
    ]);
    try {
      await onSend({ text: item.text, clientMsgId: item.clientMsgId });
    } catch (error) {
      setOutgoing((all) =>
        all.map((o) =>
          o.clientMsgId === item.clientMsgId
            ? { ...o, state: "failed", error: errorMessage(error) }
            : o,
        ),
      );
    }
  };

  const submit = () => {
    if (!text.trim() || text.length > MAX) return;
    const item: Outgoing = { clientMsgId: newId(), text, state: "sending" };
    setText("");
    void send(item);
  };

  return (
    <div
      className={cn(
        "flex flex-col bg-card",
        embedded
          ? "min-h-0 flex-1"
          : "min-h-[28rem] rounded-xl border border-border",
      )}
    >
      <div
        className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-surface-raised/40 p-4"
        role="log"
        aria-live="polite"
        aria-label="Conversation"
      >
        {hasOlder && (
          <div className="text-center">
            <Button
              size="sm"
              variant="ghost"
              disabled={loadingOlder}
              onClick={onLoadOlder}
            >
              {loadingOlder ? "Loading…" : "Show earlier messages"}
            </Button>
          </div>
        )}
        {messages.length === 0 && pending.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            No messages yet.
          </p>
        )}
        {messages.map((m) => {
          const own = (mine === "staff") === m.fromStaff;
          return (
            <div
              key={m.id}
              className={cn("flex", own ? "justify-end" : "justify-start")}
            >
              <div
                className={cn(
                  "max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-sm",
                  own
                    ? "rounded-br-sm bg-foreground text-background"
                    : "rounded-bl-sm border border-border bg-card",
                )}
              >
                <p className="mb-1 text-[11px] font-medium opacity-75">
                  {m.fromStaff ? "True Casting team" : own ? "You" : "Member"} ·{" "}
                  {formatDateTime(m.createdAt)}
                </p>
                <p className="whitespace-pre-wrap break-words">{m.text}</p>
              </div>
            </div>
          );
        })}
        {pending.map((o) => (
          <div key={o.clientMsgId} className="flex justify-end">
            <div className="max-w-[80%] rounded-lg bg-brand/5 px-3 py-2 text-sm">
              <p className="whitespace-pre-wrap break-words">{o.text}</p>
              {o.state === "sending" ? (
                <p className="text-[11px] text-muted-foreground">Sending…</p>
              ) : (
                <p className="flex items-center gap-2 text-[11px] text-destructive">
                  Not sent{o.error ? `: ${o.error}` : ""}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => void send(o)}
                  >
                    Retry
                  </button>
                </p>
              )}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      {disabled ? (
        <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
          {disabled}
        </p>
      ) : (
        <form
          className="space-y-2 border-t border-border p-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label htmlFor={`${id}-text`} className="sr-only">
            Message
          </label>
          <Textarea
            id={`${id}-text`}
            value={text}
            rows={2}
            className="min-h-12 max-h-36 resize-none rounded-xl"
            maxLength={MAX}
            placeholder={placeholder}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (
                !event.nativeEvent.isComposing &&
                event.key === "Enter" &&
                (event.ctrlKey || event.metaKey)
              ) {
                event.preventDefault();
                submit();
              }
            }}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {text.length}/{MAX} · Ctrl+Enter to send
            </span>
            <Button type="submit" size="sm" disabled={!text.trim()}>
              Send
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
