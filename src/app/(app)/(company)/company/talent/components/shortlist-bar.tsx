"use client";

/** Bottom bar on talent discovery once something is shortlisted: photos, count, Compare shortlist. */
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MediaPreview } from "@/components/ui/media-viewer";
import { NameAvatar } from "@/components/ui/name-avatar";
import { OptionSelect } from "@/components/ui/select";
import { useShortlists } from "@/services/talent";

export function ShortlistBar() {
  const router = useRouter();
  const shortlists = useShortlists();
  const lists = (shortlists.data?.items ?? []).filter((l) => l.itemsCount > 0);
  const [chosen, setChosen] = useState("");
  if (lists.length === 0) return null;
  const total = lists.reduce((sum, l) => sum + l.itemsCount, 0);
  const preview = lists.flatMap((l) => l.preview).slice(0, 4);
  const target = lists.length === 1 ? lists[0].id : chosen;
  return (
    <div className="sticky bottom-3 z-20 mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/95 px-4 py-2.5 shadow-lg">
      <div className="flex items-center gap-3">
        <div className="flex -space-x-2">
          {preview.map((p) =>
            p.photo?.url ? (
              <MediaPreview
                key={p.talentId}
                media={p.photo}
                variant="w320"
                className="h-8 w-8 rounded-full ring-2 ring-card"
                alt={p.name}
              />
            ) : (
              <NameAvatar key={p.talentId} name={p.name} size="sm" />
            ),
          )}
        </div>
        <p className="text-sm">
          <span className="font-semibold">{total}</span> shortlisted
        </p>
      </div>
      <div className="flex items-center gap-2">
        {lists.length > 1 && (
          <OptionSelect
            value={chosen}
            onValueChange={setChosen}
            placeholder="Which list?"
            options={lists.map((l) => ({ value: l.id, label: l.name }))}
            aria-label="Shortlist to compare"
            className="w-40"
          />
        )}
        <Button
          size="sm"
          disabled={!target}
          onClick={() =>
            router.push(`/company/shortlists/${target}/compare` as Route)
          }
        >
          Compare shortlist
        </Button>
      </div>
    </div>
  );
}
