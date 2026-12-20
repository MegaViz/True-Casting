"use client";

/**
 * "Sign-in and security": email, password, and two-factor authentication
 * (turn on, switch method, new recovery codes, turn off). Shared by the member
 * and company settings and the admin account page. Every change goes through
 * `useReauth`, so a lapsed re-authentication asks for it and retries once.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  email as emailRule,
  password as passwordRule,
  pattern,
} from "@truecasting/validation";
import { useId, useState } from "react";
import { PasswordStrengthMeter } from "@/components/common/auth/password-strength-meter";
import { useReauth } from "@/components/common/auth/reauth-dialog";
import {
  RecoveryCodesPanel,
  TwoFactorSetup,
} from "@/components/common/auth/two-factor-setup";
import { Section } from "@/components/common/page-parts";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinners";
import { Pill } from "@/components/ui/status-badge";
import { errorMessage } from "@/lib/api/errors";
import type { MfaMethod, SecurityOverview } from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import { formatDate } from "@/lib/format";
import { showSuccessToast } from "@/lib/toast/toast-api";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { authRequests } from "@/services/auth";

const SECURITY_KEY = ["me", "security"] as const;
const METHOD_LABEL: Record<MfaMethod, string> = {
  TOTP: "Authenticator app",
  EMAIL: "Email code",
};

type View =
  | { name: "overview" }
  | { name: "setup"; method: MfaMethod }
  | { name: "codes"; codes: string[] };

export function SecuritySettings({
  title = "Sign-in and security",
  mfaOnly = false,
}: {
  title?: string;
  /** Only the two-factor controls (staff manage email and password in their own sections). */
  mfaOnly?: boolean;
}) {
  const { user, reloadUser } = useAuth();
  const queryClient = useQueryClient();
  const { run } = useReauth();
  const [view, setView] = useState<View>({ name: "overview" });
  const [confirming, setConfirming] = useState<"disable" | "codes" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const security = useQuery({
    queryKey: SECURITY_KEY,
    queryFn: () => authRequests.security(),
  });
  const info = security.data;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: SECURITY_KEY });
    await reloadUser().catch(() => null);
  };

  const act = async (action: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (e) {
      if (!(e instanceof Error && e.message === "cancelled"))
        setError(errorMessage(e));
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  };

  if (security.isLoading || !info)
    return (
      <Section title={title}>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="h-4 w-4" /> Loading…
        </div>
      </Section>
    );

  if (view.name === "setup")
    return (
      <Section title="Set up two-factor authentication">
        <TwoFactorSetup
          method={view.method}
          onCancel={() => setView({ name: "overview" })}
          onDone={async () => {
            setView({ name: "overview" });
            await refresh();
          }}
        />
      </Section>
    );

  if (view.name === "codes")
    return (
      <Section title="Your new recovery codes">
        <RecoveryCodesPanel
          codes={view.codes}
          onSaved={async () => {
            setView({ name: "overview" });
            await refresh();
          }}
        />
      </Section>
    );

  return (
    <Section title={title}>
      <div className="space-y-5 text-sm">
        {!mfaOnly && (
          <EmailRow
            info={info}
            email={user?.email ?? null}
            onChanged={refresh}
          />
        )}
        {!mfaOnly && info.hasPassword && <PasswordRow />}
        <div
          className={
            mfaOnly ? "space-y-3" : "space-y-3 border-t border-border pt-4"
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <p className="font-medium">Two-factor authentication</p>
              <p className="text-muted-foreground">
                {info.method
                  ? `On: ${METHOD_LABEL[info.method]}. ${info.recoveryCodesLeft} recovery code${info.recoveryCodesLeft === 1 ? "" : "s"} left.`
                  : "Off. Ask for a code after your password, phone or Google sign-in."}
              </p>
            </div>
            <Pill tone={info.method ? "success" : "neutral"}>
              {info.method ? METHOD_LABEL[info.method] : "Off"}
            </Pill>
          </div>
          {info.lockedUntil && (
            <p role="status" className="text-muted-foreground">
              Paused after too many wrong codes until{" "}
              {formatDate(info.lockedUntil)}.
            </p>
          )}
          <MethodHints info={info} />
          <div className="flex flex-wrap justify-end gap-2">
            {info.allowedMethods
              .filter((method) => method !== info.method)
              .map((method) => (
                <Button
                  key={method}
                  variant={info.method ? "outline" : "default"}
                  disabled={!info.canEnrol || busy}
                  onClick={() => setView({ name: "setup", method })}
                >
                  {info.method
                    ? `Switch to ${METHOD_LABEL[method].toLowerCase()}`
                    : `Use ${METHOD_LABEL[method].toLowerCase()}`}
                </Button>
              ))}
            {info.method === "TOTP" && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setView({ name: "setup", method: "TOTP" })}
              >
                Set up a new device
              </Button>
            )}
            {info.method && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setConfirming("codes")}
              >
                New recovery codes
              </Button>
            )}
            {info.method && !info.required && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setConfirming("disable")}
              >
                Turn off
              </Button>
            )}
          </div>
          {info.method && info.required && (
            <p className="text-xs text-muted-foreground">
              Two-factor authentication is mandatory for your account.
            </p>
          )}
          {!info.canEnrol && !info.method && (
            <p className="text-xs text-muted-foreground">
              Two-factor authentication is not available for members yet.
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={confirming === "disable"}
        onOpenChange={(open) => !open && setConfirming(null)}
        title="Turn off two-factor authentication?"
        description="Anyone with your password (or phone, or Google account) could then sign in. Your other devices are signed out."
        confirmLabel="Turn off"
        destructive
        loading={busy}
        onConfirm={() =>
          act(async () => {
            await run(() => authRequests.disableMfa());
            showSuccessToast("Two-factor authentication turned off");
            await refresh();
          })
        }
      />
      <ConfirmDialog
        open={confirming === "codes"}
        onOpenChange={(open) => !open && setConfirming(null)}
        title="Get new recovery codes?"
        description="Your old codes stop working. Your other devices are signed out."
        confirmLabel="Get new codes"
        loading={busy}
        onConfirm={() =>
          act(async () => {
            const result = await run(() => authRequests.newRecoveryCodes());
            showSuccessToast("New recovery codes generated");
            setView({ name: "codes", codes: result.recoveryCodes });
          })
        }
      />
    </Section>
  );
}

/** Honest limits of each method, shown where the choice is made. */
function MethodHints({ info }: { info: SecurityOverview }) {
  if (info.method === "EMAIL")
    return (
      <p className="text-xs text-muted-foreground">
        Codes go to {info.emailMasked}. If you sign in with Google, this is the
        same mailbox, so an authenticator app protects you better.
      </p>
    );
  if (info.method) return null;
  return (
    <p className="text-xs text-muted-foreground">
      An authenticator app is the safer choice. Email codes also work, but they
      are only as strong as your mailbox.
    </p>
  );
}

function EmailRow({
  info,
  email,
  onChanged,
}: {
  info: SecurityOverview;
  email: string | null;
  onChanged: () => Promise<void>;
}) {
  const id = useId();
  const { run } = useReauth();
  const [editing, setEditing] = useState(false);
  const [address, setAddress] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useFieldErrors(
    {
      address: {
        label: "New email address",
        required: !sent,
        rules: [emailRule()],
      },
      code: {
        label: "Code",
        required: sent,
        rules: [pattern(/^\d{6}$/, "Enter the 6-digit code from the email.")],
      },
    },
    { address: sent ? "" : address, code: sent ? code : "" },
  );

  const reset = () => {
    setEditing(false);
    setSent(false);
    setCode("");
    setAddress("");
    setError(null);
    form.reset();
  };

  const submit = async () => {
    setError(null);
    if (!form.validate()) return;
    setBusy(true);
    try {
      if (!sent) {
        await run(() => authRequests.changeEmail(address.trim().toLowerCase()));
        setSent(true);
        showSuccessToast("Verification code sent");
      } else {
        await run(() => authRequests.confirmEmail(code));
        reset();
        showSuccessToast("Email updated");
        await onChanged();
      }
    } catch (e) {
      if (!(e instanceof Error && e.message === "cancelled"))
        setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">Email</p>
          <p className="text-muted-foreground">
            {email ?? "No email yet."}
            {info.method === "EMAIL" ? " Used for your sign-in codes." : ""}
          </p>
        </div>
        {!editing && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            {email ? "Change email" : "Add email"}
          </Button>
        )}
      </div>
      {editing && (
        <form
          className="space-y-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {!sent ? (
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-email`} required>
                New email address
              </Label>
              <Input
                id={`${id}-email`}
                type="email"
                autoComplete="email"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                {...form.field("address")}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-code`} required>
                Code we sent to the new address
              </Label>
              <Input
                id={`${id}-code`}
                inputMode="numeric"
                maxLength={6}
                autoComplete="one-time-code"
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, ""))
                }
                {...form.field("code")}
              />
              <p className="text-xs text-muted-foreground">
                If that address belongs to someone else, no code arrives.
              </p>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={reset}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              {sent ? "Confirm" : "Send code"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

function PasswordRow() {
  const id = useId();
  const { run } = useReauth();
  const { signOut } = useAuth();
  const [editing, setEditing] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useFieldErrors(
    {
      current: { label: "Current password", required: true },
      next: {
        label: "New password",
        required: true,
        rules: [
          passwordRule(),
          (v: string) =>
            v === current
              ? "Choose a password different from your current one."
              : undefined,
        ],
      },
    },
    { current, next },
  );

  const submit = async () => {
    setError(null);
    if (!form.validate()) return;
    setBusy(true);
    try {
      await run(() =>
        authRequests.changePassword({
          currentPassword: current,
          newPassword: next,
        }),
      );
      showSuccessToast("Password updated");
      // Every session ended, this one included.
      await signOut();
    } catch (e) {
      if (!(e instanceof Error && e.message === "cancelled"))
        setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">Password</p>
          <p className="text-muted-foreground">
            Changing it signs you out everywhere.
          </p>
        </div>
        {!editing && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            Change password
          </Button>
        )}
      </div>
      {editing && (
        <form
          className="space-y-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-current`} required>
              Current password
            </Label>
            <Input
              id={`${id}-current`}
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(event) => setCurrent(event.target.value)}
              {...form.field("current")}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-new`} required>
              New password
            </Label>
            <Input
              id={`${id}-new`}
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(event) => setNext(event.target.value)}
              {...form.field("next")}
            />
            <PasswordStrengthMeter password={next} />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Change password
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
