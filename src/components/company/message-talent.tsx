"use client";

/** Start a conversation with a talent about one of the company's live listings. */
import { useId, useState } from "react";
import { UnlockChatDialog } from "@/components/common/chat/unlock-chat-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/ui/select";
import { useMyListings } from "@/services/listings";

export function LiveListingSelect({
  id,
  value,
  onValueChange,
}: {
  id: string;
  value: string;
  onValueChange: (id: string) => void;
}) {
  const live = useMyListings("LIVE");
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} required>
        Listing
      </Label>
      <OptionSelect
        id={id}
        value={value}
        onValueChange={onValueChange}
        options={live.items.map((l) => ({ value: l.id, label: l.title }))}
        placeholder={
          live.isLoading
            ? "Loading…"
            : live.items.length === 0
              ? "No live listings"
              : "Choose a listing"
        }
        disabled={live.items.length === 0}
      />
    </div>
  );
}

export function MessageTalentButton({
  talentId,
  talentName,
  size = "sm",
}: {
  talentId: string;
  talentName: string;
  size?: "sm" | "default";
}) {
  const id = useId();
  const [picking, setPicking] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [listingId, setListingId] = useState("");
  return (
    <>
      <Button size={size} onClick={() => setPicking(true)}>
        Message
      </Button>
      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Which listing is this about?</DialogTitle>
            <DialogDescription>
              Conversations are tied to one of your live listings.
            </DialogDescription>
          </DialogHeader>
          <div className="px-2">
            <LiveListingSelect
              id={`${id}-listing`}
              value={listingId}
              onValueChange={setListingId}
            />
          </div>
          <DialogFooter>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setPicking(false)}>
                Cancel
              </Button>
              <Button
                disabled={!listingId}
                onClick={() => {
                  setPicking(false);
                  setUnlocking(true);
                }}
              >
                Continue
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {listingId && (
        <UnlockChatDialog
          open={unlocking}
          onOpenChange={setUnlocking}
          listingId={listingId}
          talentId={talentId}
          talentName={talentName}
        />
      )}
    </>
  );
}
