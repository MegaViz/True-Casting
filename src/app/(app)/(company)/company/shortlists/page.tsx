"use client";

/**
 * Shortlists: 2-column workspace with searchable shortlist cards (including
 * talent avatar previews & quick compare) on left and sticky Create / Summary
 * rail on right.
 */
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Field, PageTitle, Section } from "@/components/common/page-parts";
import { ShortlistsSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  ArrowUpRight,
  Check,
  Columns3,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { QueryState } from "@/components/ui/query-state";
import { Pill } from "@/components/ui/status-badge";
import type { ShortlistSummary } from "@/lib/api/types";
import { formatRelative } from "@/lib/format";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import {
  useCreateShortlist,
  useDeleteShortlist,
  useRenameShortlist,
  useShortlists,
} from "@/services/talent";

export default function ShortlistsPage() {
  const lists = useShortlists();
  const create = useCreateShortlist();
  const rename = useRenameShortlist();
  const remove = useDeleteShortlist();
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const form = useFieldErrors(
    { name: { label: "Shortlist name", required: true } },
    { name },
  );
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [deleting, setDeleting] = useState<ShortlistSummary | null>(null);

  const items = lists.data?.items ?? [];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((l) => l.name.toLowerCase().includes(q)) : items;
  }, [items, query]);
  const totalTalent = items.reduce((sum, l) => sum + l.itemsCount, 0);
  const comparable = items.filter((l) => l.itemsCount > 1);

  return (
    <div className="space-y-4">
      <PageTitle
        title="Shortlists"
        description="Organize talent by campaign or role, add private team notes, and compare candidates side by side."
        actions={
          <Button size="sm" variant="outline" asChild>
            <Link href="/company/talent">
              <Search className="h-3.5 w-3.5" aria-hidden />
              Discover talent
            </Link>
          </Button>
        }
      />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-3">
          {items.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
              <Input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter shortlists by name…"
                aria-label="Filter shortlists"
                icon={<Search className="h-4 w-4" aria-hidden />}
                className="sm:w-72"
              />
              <p className="text-xs font-medium tabular-nums text-muted-foreground">
                {filtered.length} of {items.length} list
                {items.length === 1 ? "" : "s"}
              </p>
            </div>
          )}

          <QueryState
            query={lists}
            skeleton={<ShortlistsSkeleton />}
            isEmpty={(data) => data.items.length === 0}
            empty={{
              title: "No shortlists yet",
              description:
                "Create a shortlist on the right or save directly from any talent profile.",
              illustration: "people",
            }}
          >
            {() =>
              filtered.length === 0 ? (
                <Section>
                  <p className="text-sm text-muted-foreground">
                    No shortlists match “{query}”.
                  </p>
                </Section>
              ) : (
                <ul className="grid gap-3.5 sm:grid-cols-2 2xl:grid-cols-3">
                  {filtered.map((list) => (
                    <li
                      key={list.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-border-strong"
                    >
                      {editing?.id === list.id ? (
                        <form
                          className="flex flex-col gap-2"
                          onSubmit={async (event) => {
                            event.preventDefault();
                            if (!editing.name.trim()) return;
                            await rename.mutateAsync({
                              id: list.id,
                              name: editing.name.trim(),
                            });
                            setEditing(null);
                          }}
                        >
                          <Input
                            value={editing.name}
                            onChange={(event) =>
                              setEditing({
                                id: list.id,
                                name: event.target.value,
                              })
                            }
                            aria-label="Shortlist name"
                            maxLength={80}
                            autoFocus
                          />
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditing(null)}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden />
                              Cancel
                            </Button>
                            <Button
                              type="submit"
                              size="sm"
                              loading={rename.isPending}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden />
                              Save
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <Link
                            href={`/company/shortlists/${list.id}` as Route}
                            className="min-w-0 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate font-display text-base font-semibold text-foreground">
                                  {list.name}
                                </p>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                  Updated {formatRelative(list.updatedAt)}
                                </p>
                              </div>
                              <Pill>
                                <Users className="mr-1 h-3 w-3" aria-hidden />
                                {list.itemsCount}
                              </Pill>
                            </div>

                            {list.preview.length > 0 ? (
                              <div className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-surface-raised/50 px-2.5 py-2">
                                <div className="flex -space-x-2">
                                  {list.preview
                                    .slice(0, 4)
                                    .map((p) =>
                                      p.photo?.url ? (
                                        <MediaPreview
                                          key={p.talentId}
                                          media={p.photo}
                                          variant="w320"
                                          className="h-7 w-7 rounded-full ring-2 ring-card"
                                          alt={p.name}
                                        />
                                      ) : (
                                        <NameAvatar
                                          key={p.talentId}
                                          name={p.name}
                                          size="xs"
                                        />
                                      ),
                                    )}
                                </div>
                                <p className="min-w-0 truncate text-xs text-muted-foreground">
                                  {list.preview.map((p) => p.name).join(", ")}
                                </p>
                              </div>
                            ) : (
                              <p className="rounded-lg border border-dashed border-border px-2.5 py-2 text-xs text-muted-foreground">
                                Empty list · add talent from search
                              </p>
                            )}
                          </Link>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                            <div className="flex items-center gap-1.5">
                              <Button size="sm" variant="outline" asChild>
                                <Link
                                  href={
                                    `/company/shortlists/${list.id}` as Route
                                  }
                                >
                                  Open
                                </Link>
                              </Button>
                              {list.itemsCount > 1 && (
                                <Button size="sm" variant="ghost" asChild>
                                  <Link
                                    href={
                                      `/company/shortlists/${list.id}/compare` as Route
                                    }
                                  >
                                    <Columns3
                                      className="h-3.5 w-3.5"
                                      aria-hidden
                                    />
                                    Compare
                                  </Link>
                                </Button>
                              )}
                            </div>
                            <div className="flex items-center gap-0.5">
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Rename ${list.name}`}
                                title="Rename"
                                onClick={() =>
                                  setEditing({ id: list.id, name: list.name })
                                }
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden />
                              </Button>
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Delete ${list.name}`}
                                title="Delete"
                                onClick={() => setDeleting(list)}
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                              </Button>
                            </div>
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )
            }
          </QueryState>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-14">
          <Section
            title="New shortlist"
            description="Group talent for a role, campaign, or client pitch."
          >
            <form
              className="space-y-3"
              noValidate
              onSubmit={async (event) => {
                event.preventDefault();
                if (!form.validate()) return;
                await create.mutateAsync(name.trim()).catch(() => null);
                setName("");
                form.reset();
              }}
            >
              <Field
                id="new-shortlist-name"
                label="Shortlist name"
                required
                error={form.errors.name}
              >
                <Input
                  id="new-shortlist-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onBlur={() => form.touch("name")}
                  placeholder="e.g. Diwali Reel Creators"
                  maxLength={80}
                />
              </Field>
              <Button
                type="submit"
                size="sm"
                className="w-full"
                loading={create.isPending}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Create shortlist
              </Button>
            </form>
          </Section>

          <Section title="Overview">
            <dl className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg border border-border/70 bg-surface-raised/50 p-2.5">
                <dd className="font-display text-xl font-bold tabular-nums text-foreground">
                  {items.length}
                </dd>
                <dt className="text-[11px] font-medium text-muted-foreground">
                  Shortlists
                </dt>
              </div>
              <div className="rounded-lg border border-border/70 bg-surface-raised/50 p-2.5">
                <dd className="font-display text-xl font-bold tabular-nums text-foreground">
                  {totalTalent}
                </dd>
                <dt className="text-[11px] font-medium text-muted-foreground">
                  Saved talent
                </dt>
              </div>
            </dl>
            {comparable.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-border/70 pt-3">
                <p className="text-xs font-medium text-foreground">
                  Quick compare
                </p>
                <ul className="space-y-1">
                  {comparable.slice(0, 4).map((l) => (
                    <li key={l.id}>
                      <Link
                        href={`/company/shortlists/${l.id}/compare` as Route}
                        className="flex items-center justify-between rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
                      >
                        <span className="truncate font-medium text-foreground">
                          {l.name}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                          {l.itemsCount}
                          <ArrowUpRight className="h-3 w-3" aria-hidden />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Section>
        </aside>
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete “${deleting?.name}”?`}
        description="The talent profiles are not affected."
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={async () => {
          if (deleting) await remove.mutateAsync(deleting.id);
          setDeleting(null);
        }}
      />
    </div>
  );
}
