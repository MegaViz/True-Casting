"use client";

/**
 * Turning on two-factor authentication: authenticator app (QR code and key) or
 * an emailed code, then the ten recovery codes, shown exactly once. Shared by
 * the member and company settings, the admin account page and the staff
 * enrolment page. The active method stays in force until a confirm succeeds.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { OtpInput } from "@/components/common/auth/otp-input";
import { useReauth } from "@/components/common/auth/reauth-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Check } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage, hasCode } from "@/lib/api/errors";
import type { MfaMethod, TotpSetup } from "@/lib/api/types";
import { showSuccessToast } from "@/lib/toast/toast-api";
import { authRequests } from "@/services/auth";

export function RecoveryCodesPanel({
  codes,
  continueLabel = "Done",
  onSaved,
}: {
  codes: string[];
  continueLabel?: string;
  onSaved: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Each code works once if you lose access to your second factor. They will
        not be shown again.
      </p>
      <ul className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-card p-4 font-mono text-sm sm:grid-cols-2">
        {codes.map((value) => (
          <li key={value}>{value}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button
          variant="outline"
          onClick={() => {
            navigator.clipboard
              ?.writeText(codes.join("\n"))
              .then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              })
              .catch(() => {});
          }}
        >
          {copied && <Check className="h-3.5 w-3.5" aria-hidden />}
          {copied ? "Copied" : "Copy codes"}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            const blob = new Blob([codes.join("\n")], { type: "text/plain" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "recovery-codes.txt";
            link.click();
            URL.revokeObjectURL(url);
          }}
        >
          Download
        </Button>
      </div>
      <label className="flex cursor-pointer items-center gap-2.5 text-sm">
        <Checkbox
          checked={saved}
          onCheckedChange={(checked) => setSaved(checked === true)}
        />
        I have stored these codes somewhere safe.
      </label>
      <Button className="w-full" disabled={!saved} onClick={onSaved}>
        {continueLabel}
      </Button>
    </div>
  );
}

export function TwoFactorSetup({
  method,
  onDone,
  onCancel,
  doneLabel = "Done",
}: {
  method: MfaMethod;
  /** Called after the recovery codes were saved. */
  onDone: () => void;
  onCancel?: () => void;
  doneLabel?: string;
}) {
  const id = useId();
  const { run } = useReauth();
  const [totp, setTotp] = useState<TotpSetup | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const start = useCallback(async () => {
    setError(null);
    try {
      if (method === "TOTP") {
        // Loaded on demand, in parallel with the setup request: only this step needs it.
        const qrcode = import("qrcode");
        const data = await run(() => authRequests.totpSetup());
        setTotp(data);
        const { toDataURL } = await qrcode;
        setQr(await toDataURL(data.otpauthUri, { margin: 1, width: 200 }));
      } else {
        const data = await run(() => authRequests.emailSetup());
        setHint(data.emailHint);
        setResendIn(data.resendAfter);
      }
    } catch (e) {
      setError(
        e instanceof Error && e.message === "cancelled"
          ? "Setup was cancelled."
          : errorMessage(e),
      );
    }
  }, [method, run]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void start();
  }, [start]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const confirm = async (entered = code) => {
    setError(null);
    if (!/^\d{6}$/.test(entered)) {
      setError("Enter the 6-digit code.");
      return;
    }
    setBusy(true);
    try {
      const result = await run(() =>
        method === "TOTP"
          ? authRequests.totpConfirm(entered)
          : authRequests.emailConfirm(entered),
      );
      showSuccessToast("Two-factor authentication enabled");
      setCodes(result.recoveryCodes);
    } catch (e) {
      setError(errorMessage(e));
      setCode("");
      // Expired or replaced elsewhere: start a fresh setup.
      if (hasCode(e, "MFA_SETUP_EXPIRED")) void start();
    } finally {
      setBusy(false);
    }
  };

  if (codes)
    return (
      <RecoveryCodesPanel
        codes={codes}
        continueLabel={doneLabel}
        onSaved={onDone}
      />
    );

  const ready = method === "TOTP" ? Boolean(totp) : Boolean(hint);
  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void confirm();
      }}
    >
      {method === "TOTP" ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card p-4">
          {qr ? (
            // biome-ignore lint/performance/noImgElement: generated data URL
            <img
              src={qr}
              alt="QR code for your authenticator app"
              width={200}
              height={200}
              className="rounded bg-white p-1"
            />
          ) : (
            <Skeleton className="h-[200px] w-[200px]" rounded="lg" />
          )}
          {totp && (
            <p className="break-all text-center text-xs text-muted-foreground">
              Can’t scan? Enter this key:{" "}
              <span className="font-mono text-foreground">{totp.secret}</span>
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {hint
            ? `We emailed a 6-digit code to ${hint}.`
            : "Sending a code to your email…"}
        </p>
      )}
      <div className="space-y-1.5" id={`${id}-code`}>
        <p className="text-sm font-medium">
          {method === "TOTP" ? "Code from the app" : "Code from your email"}
        </p>
        <OtpInput
          value={code}
          onChange={(value) => {
            setCode(value);
            setError(null);
            if (value.length === 6 && ready) void confirm(value);
          }}
          invalid={Boolean(error)}
          disabled={!ready || busy}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        {method === "EMAIL" && (
          <Button
            type="button"
            variant="outline"
            disabled={resendIn > 0}
            onClick={() => void start()}
          >
            {resendIn > 0 ? `Send again in ${resendIn}s` : "Send a new code"}
          </Button>
        )}
        <Button type="submit" loading={busy} disabled={!ready}>
          Turn on two-factor authentication
        </Button>
      </div>
    </form>
  );
}
