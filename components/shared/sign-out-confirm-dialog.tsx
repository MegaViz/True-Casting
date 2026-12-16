"use client";

/**
 * Shared confirmation dialog shown before signing out of the active profile.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LogOut } from "@/components/ui/icons";

export interface SignOutConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => unknown;
}

export function SignOutConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
}: SignOutConfirmDialogProps) {
  const [loading, setLoading] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!loading) onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-red-600 dark:text-red-400"
              aria-hidden
            >
              <LogOut className="h-5 w-5" />
            </span>
            <DialogTitle className="text-base font-semibold">
              Sign Out
            </DialogTitle>
          </div>
          <DialogDescription className="sr-only">
            Are you sure you want to sign out? You&apos;ll need to sign in again
            to access your account.
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Are you sure you want to sign out? You&apos;ll need to sign in again
          to access your account.
        </p>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            loading={loading}
            onClick={async () => {
              setLoading(true);
              try {
                await Promise.resolve(onConfirm());
                onOpenChange(false);
              } finally {
                setLoading(false);
              }
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden />
            Sign Out
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
