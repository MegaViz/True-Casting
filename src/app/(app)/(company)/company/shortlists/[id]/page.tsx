"use client";

/** One shortlist: summary strip + 3-col grid of talent with private notes. */
import type { Route } from "next";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { TalentHeader } from "@/app/(app)/(company)/company/components/talent-profile-view";
import {
  PageHeaderActions,
  PageTitle,
  StatCard,
} from "@/components/common/page-parts";
import { ShortlistDetailSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Check,
  Columns3,
  Download,
  Trash2,
  Users,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { QueryState } from "@/components/ui/query-state";
import { formatRelative } from "@/lib/format";
import { useCsvExport, useCurrentSubscription } from "@/services/billing";
import { useShortlist, useShortlistItem } from "@/services/talent";

export default function ShortlistPage() {
  const { id } = useParams<{ id: string }>();
  const list = useShortlist(id);
  const item = useShortlistItem();
  const plan = useCurrentSubscription();
  const exporter = useCsvExport(`/shortlists/${id}/export`);
  const canExport = plan.data?.entitlements.exports ?? false;
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [pendingAction, setPendingAction] = useState<{
    talentId: string;
    type: "save" | "remove";
  } | null>(null);

  return (
    <QueryState query={list} skeleton={<ShortlistDetailSkeleton />}>
      {(data) => {
        const actions = (
          <>
            <Button size="sm" variant="ghost" asChild>
              <Link href={"/company/shortlists" as Route}>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                All shortlists
              </Link>
            </Button>
            {data.items.length > 1 && (
              <Button size="sm" variant="outline" asChild>
                <Link href={`/company/shortlists/${id}/compare` as Route}>
                  <Columns3 className="h-3.5 w-3.5" aria-hidden />
                  Compare
                </Link>
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={
                !canExport || exporter.isPending || data.items.length === 0
              }
              title={
                canExport
                  ? undefined
                  : "Exports come with a Starter or Growth plan"
              }
              onClick={() => exporter.mutate()}
            >
              <Download className="h-3.5 w-3.5" aria-hidden />
              {exporter.isPending ? "Exporting…" : "Export CSV"}
            </Button>
          </>
        );

        return (
          <div className="space-y-4">
            <PageHeaderActions>{actions}</PageHeaderActions>
            <PageTitle
              title={data.name}
              description={`${data.items.length} saved talent${canExport ? "" : " · CSV exports come with a Starter or Growth plan"}`}
              actions={
                <div className="flex flex-wrap gap-2 lg:hidden">{actions}</div>
              }
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <StatCard
                label="Saved talent"
                value={data.items.length}
                icon={<Users className="h-3.5 w-3.5" aria-hidden />}
                tone="brand"
              />
              <StatCard
                label="Side-by-side compare"
                value={
                  data.items.length > 1
                    ? `Up to ${Math.min(4, data.items.length)}`
                    : "Need 2+"
                }
                href={
                  data.items.length > 1
                    ? `/company/shortlists/${id}/compare`
                    : undefined
                }
                icon={<Columns3 className="h-3.5 w-3.5" aria-hidden />}
                hint={
                  data.items.length > 1
                    ? "Compare reach, rates & match"
                    : "Add another profile to compare"
                }
              />
              <StatCard
                label="CSV export"
                value={canExport ? "Ready" : "Plan feature"}
                icon={<Download className="h-3.5 w-3.5" aria-hidden />}
                href={!canExport ? "/company/wallet/buy" : undefined}
                hint={
                  canExport
                    ? "Includes rates & notes"
                    : "Included on Starter & Growth"
                }
              />
            </div>

            {data.items.length === 0 ? (
              <p className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
                Nobody here yet. Use “Shortlist” on a talent profile or in
                search.
              </p>
            ) : (
              <ul className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {data.items.map((entry) => {
                  const isSaving =
                    pendingAction?.talentId === entry.talentId &&
                    pendingAction.type === "save";
                  const isRemoving =
                    pendingAction?.talentId === entry.talentId &&
                    pendingAction.type === "remove";
                  const rowBusy = isSaving || isRemoving;
                  return (
                    <li
                      key={entry.talentId}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-border-strong"
                    >
                      {entry.profile ? (
                        <TalentHeader profile={entry.profile} />
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          This profile is no longer visible.
                        </p>
                      )}
                      <form
                        className="flex gap-2"
                        onSubmit={async (event) => {
                          event.preventDefault();
                          if (rowBusy) return;
                          setPendingAction({
                            talentId: entry.talentId,
                            type: "save",
                          });
                          try {
                            await item.mutateAsync({
                              shortlistId: data.id,
                              talentId: entry.talentId,
                              note:
                                notes[entry.talentId] ??
                                entry.note ??
                                undefined,
                            });
                          } finally {
                            setPendingAction(null);
                          }
                        }}
                      >
                        <Input
                          value={notes[entry.talentId] ?? entry.note ?? ""}
                          onChange={(event) =>
                            setNotes((current) => ({
                              ...current,
                              [entry.talentId]: event.target.value,
                            }))
                          }
                          placeholder="Add a private team note…"
                          aria-label="Note"
                          maxLength={500}
                          inputSize="sm"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          variant="outline"
                          loading={isSaving}
                          disabled={rowBusy}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden />
                          Save
                        </Button>
                      </form>
                      <div className="flex items-center justify-between border-t border-border/60 pt-2.5 text-xs text-muted-foreground">
                        <span>Added {formatRelative(entry.addedAt)}</span>
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={isRemoving}
                            disabled={rowBusy}
                            onClick={async () => {
                              if (rowBusy) return;
                              setPendingAction({
                                talentId: entry.talentId,
                                type: "remove",
                              });
                              try {
                                await item.mutateAsync({
                                  shortlistId: data.id,
                                  talentId: entry.talentId,
                                  remove: true,
                                });
                              } finally {
                                setPendingAction(null);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden />
                            Remove
                          </Button>
                          {entry.profile && (
                            <Button size="sm" asChild>
                              <Link
                                href={
                                  `/company/talent/${entry.talentId}` as Route
                                }
                              >
                                Profile
                              </Link>
                            </Button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      }}
    </QueryState>
  );
}
