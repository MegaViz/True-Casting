"use client";

/**
 * Full-screen states shared by the guarded layouts: suspended/blocked
 * account, session restore failure, and the maintenance banner.
 */
import { useState } from "react";
import { SignOutConfirmDialog } from "@/components/common/sign-out-confirm-dialog";
import {
  NewSupportForm,
  SupportThreadView,
} from "@/components/common/support/support-views";
import { Button } from "@/components/ui/button";
import { AlertTriangle, ShieldAlert } from "@/components/ui/icons";
import type { PublicMember } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { useAppConfig } from "@/services/catalog";
import { useSupportThreads } from "@/services/support";

/** A suspended member appeals through a support conversation (no app shell). */
function Appeal() {
  const threads = useSupportThreads();
  const [opened, setOpened] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const existing = threads.items.find(
    (t) => t.category === "APPEAL" && t.status !== "RESOLVED",
  );
  const threadId = opened ?? existing?.id ?? null;
  if (threads.isLoading) return null;
  if (threadId)
    return (
      <div className="text-left">
        <SupportThreadView id={threadId} />
      </div>
    );
  if (!writing)
    return (
      <div className="flex justify-end">
        <Button onClick={() => setWriting(true)}>Appeal this decision</Button>
      </div>
    );
  return (
    <div className="text-left">
      <NewSupportForm appeal onOpened={setOpened} />
    </div>
  );
}

export function SuspendedScreen({
  user,
  onSignOut,
}: {
  user: PublicMember;
  onSignOut: () => unknown;
}) {
  const config = useAppConfig();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const support = config.data?.support.email;
  const blocked = user.status === "BLOCKED";
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-xl space-y-4 rounded-xl border border-border bg-card p-4 text-center sm:p-6">
        <ShieldAlert className="mx-auto h-8 w-8 text-destructive" aria-hidden />
        <h1 className="font-display text-xl font-semibold">
          {blocked ? "Your account is blocked" : "Your account is suspended"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {blocked
            ? "You can no longer use this account."
            : "You can sign in, but you cannot post, apply, message or buy until the suspension ends."}
        </p>
        {user.statusReason && (
          <p className="break-words rounded-lg bg-muted px-3 py-2 text-xs sm:text-sm">
            <span className="font-medium">Reason:</span> {user.statusReason}
          </p>
        )}
        {support && (
          <p className="text-sm text-muted-foreground">
            Questions? Write to{" "}
            <a className="underline break-all" href={`mailto:${support}`}>
              {support}
            </a>
            .
          </p>
        )}
        {!blocked && <Appeal />}
        <Button
          variant="outline"
          className="w-full sm:w-auto"
          onClick={() => setConfirmSignOut(true)}
        >
          Sign out
        </Button>
      </div>
      <SignOutConfirmDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        onConfirm={onSignOut}
      />
    </main>
  );
}

export function MaintenanceBanner({ className }: { className?: string } = {}) {
  const config = useAppConfig();
  if (!config.data?.maintenance) return null;
  return (
    <div
      role="status"
      className={cn(
        "mx-3 mt-2 flex items-start gap-2.5 rounded-xl border border-amber-300/90 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950 sm:mx-4 sm:items-center sm:gap-3 sm:px-4 sm:py-3 sm:text-sm lg:mx-6 dark:border-amber-700/60 dark:bg-amber-950/45 dark:text-amber-100",
        className,
      )}
    >
      <AlertTriangle
        className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0 dark:text-amber-400"
        aria-hidden
      />
      <span className="min-w-0 flex-1 break-words leading-relaxed">
        {config.data.maintenanceMessage ||
          "Scheduled maintenance is in progress. Some actions may be unavailable."}
      </span>
    </div>
  );
}

export function SessionErrorScreen({ onRetry }: { onRetry: () => unknown }) {
  const [busy, setBusy] = useState(false);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-6">
      <div className="max-w-sm space-y-3 text-center">
        <h1 className="font-display text-lg font-semibold">
          We could not restore your session
        </h1>
        <p className="text-sm text-muted-foreground">
          Check your connection and try again.
        </p>
        <Button
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await Promise.resolve(onRetry());
            } finally {
              setBusy(false);
            }
          }}
        >
          Try again
        </Button>
      </div>
    </main>
  );
}
