"use client";

/** "Save to shortlist" menu: pick an existing list or create one. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BookmarkPlus } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCreateShortlist,
  useShortlistItem,
  useShortlists,
} from "@/services/talent";

export function AddToShortlist({
  talentId,
  size = "sm",
}: {
  talentId: string;
  size?: "sm" | "default";
}) {
  const lists = useShortlists();
  const create = useCreateShortlist();
  const item = useShortlistItem();
  const [name, setName] = useState("");
  const busy = item.isPending || create.isPending;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size={size} loading={busy}>
          <BookmarkPlus className="h-3.5 w-3.5" /> Shortlist
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Save to</DropdownMenuLabel>
        {lists.isLoading ? (
          <div className="space-y-1.5 px-2 py-2" aria-busy="true">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" delay={50} />
          </div>
        ) : (
          <>
            {(lists.data?.items ?? []).map((list) => (
              <DropdownMenuItem
                key={list.id}
                disabled={busy}
                onSelect={() => item.mutate({ shortlistId: list.id, talentId })}
              >
                <span className="flex-1 truncate">{list.name}</span>
                <span className="text-xs text-muted-foreground">
                  {list.itemsCount}
                </span>
              </DropdownMenuItem>
            ))}
            {lists.data?.items.length === 0 && (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">
                No shortlists yet.
              </p>
            )}
          </>
        )}
        <DropdownMenuSeparator />
        <form
          className="flex gap-1 p-1"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!name.trim()) return;
            const created = await create.mutateAsync(name.trim());
            item.mutate({ shortlistId: created.id, talentId });
            setName("");
          }}
        >
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => event.stopPropagation()}
            placeholder="New shortlist"
            aria-label="New shortlist name"
            maxLength={80}
            inputSize="sm"
          />
          <Button type="submit" size="sm" loading={create.isPending}>
            Add
          </Button>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
