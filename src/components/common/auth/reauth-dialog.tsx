"use client";

/**
 * Re-authentication for sensitive actions (2FA changes, email and password
 * change, deletion, staff security settings).
 *
 * `useReauth().run(action)` runs the action; if the API answers 403
 * REAUTH_REQUIRED it opens this dialog, and after a successful proof retries the
 * action once (a cancelled dialog throws `Error("cancelled")`). A completed
 * sign-in already counts for 10 minutes, so most
 * people never see it. The proof is a primary factor (password, SMS code or
 * Google) plus, with 2FA on, the second factor or a recovery code.
 */
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { GoogleButton } from "@/components/common/auth/google-button";
import { OtpInput } from "@/components/common/auth/otp-input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage, hasCode } from "@/lib/api/errors";
import type { SecurityOverview } from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import { getDeviceId } from "@/lib/bff-api-client";
import { authRequests } from "@/services/auth";

type Run = <T>(action: () => Promise<T>) => Promise<T>;

const ReauthContext = createContext<Run | undefined>(undefined);

interface Pending {
  resolve: () => void;
  reject: (reason: unknown) => void;
}

export function ReauthProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pending = useRef<Pending | null>(null);

  const ask = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        pending.current = { resolve, reject };
        setOpen(true);
      }),
    [],
  );

  const run = useCallback<Run>(
    async (action) => {
      try {
        return await action();
      } catch (error) {
        if (!hasCode(error, "REAUTH_REQUIRED")) throw error;
        // Cancelled: callers recognise `Error("cancelled")` and show nothing.
        await ask().catch(() => {
          throw new Error("cancelled");
        });
        return action();
      }
    },
    [ask],
  );

  const finish = (ok: boolean) => {
    setOpen(false);
    const current = pending.current;
    pending.current = null;
    if (ok) current?.resolve();
    else current?.reject(new Error("cancelled"));
  };

  return (
    <ReauthContext.Provider value={run}>
      {children}
      <ReauthDialog
        open={open}
        onDone={() => finish(true)}
        onCancel={() => finish(false)}
      />
    </ReauthContext.Provider>
  );
}

/** `const { run } = useReauth(); await run(() => authRequests.disableMfa());` */
export function useReauth(): { run: Run } {
  const run = useContext(ReauthContext);
  if (!run) throw new Error("useReauth must be used within a ReauthProvider");
  return { run };
}

function ReauthDialog({
  open,
  onDone,
  onCancel,
}: {
  open: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const { user } = useAuth();
  const [info, setInfo] = useState<SecurityOverview | null>(null);
  const [password, setPassword] = useState("");
  const [sms, setSms] = useState("");
  const [smsSent, setSmsSent] = useState(false);
  const [second, setSecond] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPassword("");
    setSms("");
    setSecond("");
    setUseRecovery(false);
    setError(null);
    setSmsSent(false);
    setEmailSent(false);
    authRequests
      .security()
      .then(setInfo)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, [open]);

  const primary = info?.reauthFactors.primary;
  const method = info?.reauthFactors.second ?? null;

  const send = async (kind: "sms" | "email") => {
    setError(null);
    setBusy(true);
    try {
      if (kind === "sms" && user?.phone) {
        await authRequests.requestOtp(user.phone, getDeviceId());
        setSmsSent(true);
      } else if (kind === "email") {
        await authRequests.reauthEmailCode();
        setEmailSent(true);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (google?: string) => {
    setError(null);
    if (!info) return;
    if (primary === "password" && !password) {
      setError("Enter your password.");
      return;
    }
    if (primary === "sms" && !/^\d{6}$/.test(sms)) {
      setError("Enter the 6-digit code we texted you.");
      return;
    }
    if (method && !useRecovery && !/^\d{6}$/.test(second)) {
      setError("Enter the 6-digit code.");
      return;
    }
    if (method && useRecovery && second.trim().length < 8) {
      setError("Enter one of your recovery codes.");
      return;
    }
    setBusy(true);
    try {
      await authRequests.reauth({
        ...(primary === "password" ? { password } : {}),
        ...(primary === "sms" ? { smsCode: sms } : {}),
        ...(google ? { googleIdToken: google } : {}),
        ...(method
          ? useRecovery
            ? { recoveryCode: second.trim() }
            : { code: second }
          : {}),
      });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirm it is you</DialogTitle>
          <DialogDescription>
            This is a sensitive change. Prove it is you to continue.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {primary === "password" && (
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-password`} required>
                Password
              </Label>
              <Input
                id={`${id}-password`}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoFocus
              />
            </div>
          )}
          {primary === "sms" && (
            <div className="space-y-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={busy && !smsSent}
                onClick={() => send("sms")}
              >
                {smsSent ? "Send the code again" : "Text me a code"}
              </Button>
              <div className="space-y-1.5">
                <Label htmlFor={`${id}-sms`} required>
                  Code sent to {user?.phone}
                </Label>
                <Input
                  id={`${id}-sms`}
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  value={sms}
                  onChange={(event) =>
                    setSms(event.target.value.replace(/\D/g, ""))
                  }
                />
              </div>
            </div>
          )}
          {primary === "google" && (
            <GoogleButton onCredential={(token) => submit(token)} />
          )}
          {method && (
            <div className="space-y-2">
              {method === "EMAIL" && !useRecovery && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={busy && !emailSent}
                  onClick={() => send("email")}
                >
                  {emailSent ? "Send a new code" : "Email me a code"}
                </Button>
              )}
              {useRecovery ? (
                <div className="space-y-1.5">
                  <Label htmlFor={`${id}-recovery`} required>
                    A recovery code
                  </Label>
                  <Input
                    id={`${id}-recovery`}
                    autoComplete="off"
                    placeholder="XXXX-XXXX-XXXX-XXXX"
                    value={second}
                    onChange={(event) => setSecond(event.target.value)}
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label required>
                    {method === "EMAIL"
                      ? "Code from your email"
                      : "Code from your authenticator app"}
                  </Label>
                  <OtpInput value={second} onChange={setSecond} />
                </div>
              )}
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setUseRecovery(!useRecovery);
                  setSecond("");
                  setError(null);
                }}
              >
                {useRecovery ? "Use my code instead" : "Use a recovery code"}
              </button>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} disabled={!info}>
              Continue
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
