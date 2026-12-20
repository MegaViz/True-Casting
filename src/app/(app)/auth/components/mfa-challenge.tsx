"use client";

/**
 * Second step of every sign-in (password, phone or Google): the code for the
 * account's method (authenticator app or emailed code), or a recovery code.
 * Email is never a fallback for an authenticator account; recovery codes are
 * the only fallback.
 */
import { useEffect, useId, useState } from "react";
import { OtpInput } from "@/components/common/auth/otp-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage, hasCode } from "@/lib/api/errors";
import type { MfaChallenge as Challenge } from "@/lib/api/types";
import { type AuthUser, useAuth } from "@/lib/auth-context";
import { authRequests } from "@/services/auth";

export function MfaChallenge({
  challenge,
  onVerified,
  onCancel,
}: {
  challenge: Challenge;
  onVerified: (user: AuthUser) => void;
  /** "Start over": back to the first factor. */
  onCancel: () => void;
}) {
  const id = useId();
  const { verifyMfa } = useAuth();
  const [mode, setMode] = useState<"code" | "recovery">("code");
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(challenge.resendAfter ?? 0);
  const [hint, setHint] = useState(challenge.emailHint);
  const [sending, setSending] = useState(false);
  const email = challenge.method === "EMAIL";

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const submit = async (entered = code) => {
    setError(null);
    if (mode === "code" && !/^\d{6}$/.test(entered)) {
      setError("Enter the 6-digit code.");
      return;
    }
    if (mode === "recovery" && recovery.trim().length < 8) {
      setError("Enter one of your recovery codes.");
      return;
    }
    setBusy(true);
    try {
      onVerified(
        await verifyMfa({
          mfaToken: challenge.mfaToken,
          ...(mode === "code"
            ? { code: entered }
            : { recoveryCode: recovery.trim() }),
        }),
      );
    } catch (e) {
      setError(errorMessage(e));
      setCode("");
      // The challenge is gone (expired, used up, or a reset happened): start over.
      if (hasCode(e, "MFA_TOKEN_INVALID")) onCancel();
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError(null);
    setSending(true);
    try {
      const result = await authRequests.sendMfaEmail(challenge.mfaToken);
      setResendIn(result.resendAfter);
      setHint(result.emailHint);
      setCode("");
    } catch (e) {
      setError(errorMessage(e));
      if (hasCode(e, "MFA_TOKEN_INVALID")) onCancel();
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {mode === "code" ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {email
              ? `Enter the 6-digit code we emailed to ${hint ?? "your email"}.`
              : "Enter the 6-digit code from your authenticator app."}
          </p>
          <OtpInput
            value={code}
            onChange={(value) => {
              setCode(value);
              setError(null);
              if (value.length === 6) void submit(value);
            }}
            invalid={Boolean(error)}
            disabled={busy}
          />
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-recovery`} required>
            One of your recovery codes
          </Label>
          <Input
            id={`${id}-recovery`}
            autoComplete="off"
            autoCapitalize="characters"
            placeholder="XXXX-XXXX-XXXX-XXXX"
            value={recovery}
            onChange={(event) => {
              setRecovery(event.target.value);
              setError(null);
            }}
            autoFocus
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={busy}>
        Verify
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        {email && mode === "code" ? (
          <button
            type="button"
            className="hover:text-foreground disabled:opacity-60"
            disabled={resendIn > 0 || sending}
            onClick={resend}
          >
            {resendIn > 0
              ? `Send a new code in ${resendIn}s`
              : "Send a new code"}
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          className="hover:text-foreground"
          onClick={() => {
            setMode(mode === "code" ? "recovery" : "code");
            setError(null);
          }}
        >
          {mode === "code" ? "Use a recovery code" : "Use my code instead"}
        </button>
      </div>
      <button
        type="button"
        className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
        onClick={onCancel}
      >
        Start over
      </button>
    </form>
  );
}
