"use client";

/**
 * Public handle editor for talent (`/@handle`) and companies (`/c/handle`):
 * live availability while typing, name-based suggestions, the 30-day change
 * limit and a copyable profile link. Saves on its own button, so it can sit
 * inside a larger form without submitting it.
 */
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Field } from "@/components/shared/page-parts";
import { Button } from "@/components/ui/button";
import { Check, Copy } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import { useSaveCompanyHandle } from "@/lib/api/company";
import { useSaveTalentHandle } from "@/lib/api/talent-me";
import type { HandleCheck } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import {
  normalizeHandle,
  type ProfileKind,
  profileUrl,
} from "@/lib/profile-urls";
import { useDebounce } from "@/lib/shared/hooks/use-debounce";

const REASONS: Record<
  Extract<HandleCheck, { available: false }>["reason"],
  string
> = {
  HANDLE_INVALID:
    "Use 3 to 30 lowercase letters, numbers, dots or underscores. Start and end with a letter or number.",
  HANDLE_RESERVED: "This handle isn't allowed.",
  HANDLE_OFFENSIVE: "This handle isn't allowed.",
  HANDLE_TAKEN: "This handle is taken.",
};

const TONE = {
  ok: "text-xs font-medium text-emerald-700 dark:text-emerald-400",
  error: "text-xs font-medium text-destructive",
  muted: "text-xs text-muted-foreground",
} as const;

/** Line under the field: nothing until the draft differs from the saved handle. */
function statusOf(state: {
  dirty: boolean;
  value: string;
  checking: boolean;
  result: HandleCheck | null;
}): { tone: "muted" | "ok" | "error"; text: string } | null {
  if (!state.dirty || !state.value) return null;
  if (state.checking) return { tone: "muted", text: "Checking…" };
  if (!state.result) return null;
  return state.result.available
    ? { tone: "ok", text: `@${state.value} is available` }
    : { tone: "error", text: REASONS[state.result.reason] };
}

type SavedProfile = { handle: string; nextHandleChangeAt: string | null };

function useHandleSave(
  kind: ProfileKind,
  onSaved: (profile: SavedProfile) => void,
) {
  const talent = useSaveTalentHandle();
  const company = useSaveCompanyHandle();
  const callbacks = {
    onSuccess: (profile: SavedProfile) => {
      onSaved(profile);
    },
  };
  return {
    isPending: talent.isPending || company.isPending,
    mutate: (handle: string) =>
      kind === "talent"
        ? talent.mutate({ handle }, callbacks)
        : company.mutate(handle, callbacks),
  };
}

/** Live availability of the draft, plus suggestions from a name or a taken handle. */
function useAvailability({
  value,
  debounced,
  current,
  suggestFrom,
  enabled,
}: {
  value: string;
  debounced: string;
  current: string;
  suggestFrom?: string;
  enabled: boolean;
}) {
  const check = useQuery({
    queryKey: ["handle-check", debounced],
    queryFn: () =>
      api.get<HandleCheck>("/public/handles/check", {
        query: { handle: debounced },
        auth: false,
      }),
    enabled: enabled && debounced.length > 0 && debounced !== current,
    staleTime: 30_000,
  });
  const name = useDebounce(suggestFrom?.trim() ?? "", 600);
  const suggested = useQuery({
    queryKey: ["handle-suggestions", name],
    queryFn: () =>
      api.get<{ suggestions: string[] }>("/public/handles/suggestions", {
        query: { name },
        auth: false,
      }),
    enabled: enabled && name.length > 0,
    staleTime: 60_000,
  });
  const result = check.data?.handle === value ? check.data : null;
  const pool =
    result && !result.available
      ? result.suggestions
      : (suggested.data?.suggestions ?? []);
  return {
    result,
    suggestions: pool.filter((s) => s !== current && s !== value),
    checking: check.isFetching || debounced !== value,
  };
}

export function HandleEditor({
  kind,
  handle,
  nextChangeAt,
  suggestFrom,
}: {
  kind: ProfileKind;
  handle: string;
  nextChangeAt: string | null;
  /** A display or company name to suggest handles from. */
  suggestFrom?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState(handle);
  // The parent may not re-render with the saved profile (e.g. inside a step form).
  const [saved, setSaved] = useState<{
    handle: string;
    next: string | null;
  } | null>(null);
  const current = saved?.handle ?? handle;
  const nextAt = saved ? saved.next : nextChangeAt;
  const save = useHandleSave(kind, (profile) => {
    setSaved({ handle: profile.handle, next: profile.nextHandleChangeAt });
    setDraft(profile.handle);
  });

  const value = normalizeHandle(draft);
  const debounced = useDebounce(value, 400);
  const [mountedAt] = useState(() => Date.now());
  const locked = Boolean(nextAt && Date.parse(nextAt) > mountedAt);
  const editable = !locked;
  const dirty = value !== current;
  const { result, suggestions, checking } = useAvailability({
    value,
    debounced,
    current,
    suggestFrom,
    enabled: editable,
  });
  const link = profileUrl(kind, current);
  const submit = () => save.mutate(value);

  const status = statusOf({
    dirty,
    value,
    checking,
    result,
  });

  return (
    <div className="space-y-3">
      <Field
        id={id}
        label="Public handle"
        hint={
          locked && nextAt
            ? `You can change your handle again on ${formatDate(nextAt)}.`
            : "You can change it once every 30 days. Old links keep working."
        }
      >
        <div className="flex gap-2">
          <Input
            id={id}
            wrapperClassName="min-w-0 flex-1"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={!editable || save.isPending}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={31}
            icon={<span aria-hidden>{kind === "talent" ? "@" : "/c/"}</span>}
            aria-describedby={`${id}-status`}
          />
          {editable && (
            <Button
              type="button"
              onClick={submit}
              disabled={!dirty || !result?.available || save.isPending}
            >
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          )}
        </div>
      </Field>
      <p
        id={`${id}-status`}
        aria-live="polite"
        className={TONE[status?.tone ?? "muted"]}
      >
        {status?.text}
      </p>
      {editable && <SuggestionChips items={suggestions} onPick={setDraft} />}
      <ProfileLinkRow link={link} />
    </div>
  );
}

function SuggestionChips({
  items,
  onPick,
}: {
  items: string[];
  onPick: (handle: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-muted-foreground">Suggestions:</span>
      {items.map((suggestion) => (
        <button
          key={suggestion}
          type="button"
          onClick={() => onPick(suggestion)}
          className="min-h-12 rounded-full border border-border px-2.5 py-1 font-medium text-foreground hover:bg-muted"
        >
          @{suggestion}
        </button>
      ))}
    </div>
  );
}

function ProfileLinkRow({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
      <a
        href={link}
        target="_blank"
        rel="noopener"
        className="inline-flex min-w-0 flex-1 items-center font-medium text-accent-text underline-offset-4 hover:underline max-sm:min-h-11"
      >
        <span className="truncate">{link.replace(/^https?:\/\//, "")}</span>
      </a>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={copy}
        aria-label="Copy profile link"
      >
        {copied ? (
          <Check className="h-4 w-4" aria-hidden />
        ) : (
          <Copy className="h-4 w-4" aria-hidden />
        )}
      </Button>
    </div>
  );
}
