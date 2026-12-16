"use client";

import { length } from "@truecasting/validation";
/**
 * Encrypted chat history backup (Q-X2 b): the browser encrypts its decrypted
 * history with a passphrase only the member knows; the server stores the
 * sealed blob. Shown only while end-to-end encrypted chat is on.
 */
import { useId, useState } from "react";
import { Section } from "@/components/shared/page-parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/lib/api/account";
import { errorMessage } from "@/lib/api/errors";
import { ensureE2ee, loadWebE2ee, useE2eeEnabled } from "@/lib/e2ee/use-e2ee";
import { showToast } from "@/lib/shared/toast/toast-api";
import { useFieldErrors } from "@/lib/validation/use-field-errors";

const MIN_LENGTH = 12;

export function ChatBackupSection() {
  const id = useId();
  const enabled = useE2eeEnabled();
  const memberId = useMe().data?.user?.id;
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState<"backup" | "restore" | null>(null);
  const form = useFieldErrors(
    {
      passphrase: {
        label: "Backup passphrase",
        required: true,
        rules: [length("Backup passphrase", { min: MIN_LENGTH })],
      },
    },
    { passphrase },
  );
  if (!enabled || !memberId) return null;

  const run = async (kind: "backup" | "restore") => {
    setBusy(kind);
    try {
      if (!(await ensureE2ee(memberId)))
        throw new Error(
          "Encrypted chat is not available on this device right now. Reload the page and try again.",
        );
      const { webE2ee } = await loadWebE2ee();
      if (kind === "backup") {
        await webE2ee().backup(passphrase);
        showToast({ type: "success", payload: "Chat backup saved" });
      } else {
        const ok = await webE2ee().restore(passphrase);
        showToast(
          ok
            ? { type: "success", payload: "Chat history restored" }
            : {
                type: "error",
                payload: "No backup found, or the passphrase is wrong",
              },
        );
      }
      setPassphrase("");
    } catch (e) {
      showToast({
        type: "error",
        payload: errorMessage(
          e,
          "We couldn't reach your encrypted chats on this device. Reload the page and try again.",
        ),
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section title="Encrypted chat backup">
      <p className="text-sm text-muted-foreground">
        Your end-to-end encrypted messages can only be read on your devices.
        Save a backup locked with a passphrase to read them on a new device. We
        cannot recover a forgotten passphrase.
      </p>
      <div className="mt-3 space-y-1.5">
        <Label htmlFor={`${id}-passphrase`} required>
          Backup passphrase
        </Label>
        <Input
          id={`${id}-passphrase`}
          type="password"
          autoComplete="new-password"
          value={passphrase}
          minLength={MIN_LENGTH}
          onChange={(event) => setPassphrase(event.target.value)}
          {...form.field("passphrase")}
        />
        <p className="text-xs text-muted-foreground">
          At least {MIN_LENGTH} characters.
        </p>
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={passphrase.length < MIN_LENGTH || busy !== null}
          onClick={() => run("restore")}
        >
          {busy === "restore" ? "Restoring…" : "Restore history"}
        </Button>
        <Button
          type="button"
          disabled={passphrase.length < MIN_LENGTH || busy !== null}
          onClick={() => run("backup")}
        >
          {busy === "backup" ? "Saving…" : "Save backup"}
        </Button>
      </div>
    </Section>
  );
}
