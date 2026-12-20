"use client";

/** "Invite to opportunity": pick a live post and add a message; credits are spent only after the talent accepts. */
import { useId, useState } from "react";
import { LiveListingSelect } from "@/app/(app)/(company)/company/components/message-talent";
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
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/api/errors";
import { useBillingCatalog } from "@/services/billing";
import { useInviteTalent } from "@/services/invitations";

export function InviteTalentButton({
  talentId,
  talentName,
  size = "sm",
}: {
  talentId: string;
  talentName: string;
  size?: "sm" | "default";
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [listingId, setListingId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const invite = useInviteTalent();
  const catalog = useBillingCatalog();
  const cost = catalog.data?.unlockCost ?? 1;
  return (
    <>
      <Button size={size} variant="outline" onClick={() => setOpen(true)}>
        Invite to opportunity
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setError(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite {talentName}</DialogTitle>
            <DialogDescription>
              Messaging this talent uses {cost} credit{cost === 1 ? "" : "s"}{" "}
              after they accept your invitation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 px-2">
            <LiveListingSelect
              id={`${id}-listing`}
              value={listingId}
              onValueChange={setListingId}
            />
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-message`}>Message (optional)</Label>
              <Textarea
                id={`${id}-message`}
                rows={3}
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={!listingId || invite.isPending}
                onClick={async () => {
                  setError(null);
                  try {
                    await invite.mutateAsync({
                      listingId,
                      talentId,
                      ...(message.trim() ? { message: message.trim() } : {}),
                    });
                    setOpen(false);
                    setMessage("");
                  } catch (e) {
                    setError(errorMessage(e));
                  }
                }}
              >
                Send invitation
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
