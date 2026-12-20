"use client";

import { useQuery } from "@tanstack/react-query";
import type { CountryCode } from "libphonenumber-js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthLayout } from "@/app/(app)/auth/components/auth-layout";
import { PhoneInput } from "@/app/(app)/auth/components/phone-input";
import { validatePhone } from "@/app/(app)/auth/utils/phone";
import {
  consentVersions,
  normalizePhone,
} from "@/app/(app)/auth/utils/phone-otp";
import { OtpInput } from "@/components/common/auth/otp-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ErrorPanel } from "@/components/ui/query-state";
import { errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth-context";
import { getDeviceId } from "@/lib/bff-api-client";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { authRequests } from "@/services/auth";

export function CompanyInviteForm({ token }: { token: string }) {
  const { user, loading } = useAuth();
  const valid = /^[A-Za-z0-9_-]{43}$/.test(token);
  const invite = useQuery({
    queryKey: ["company-invite-preview", token],
    queryFn: () => authRequests.companyInvite(token),
    enabled: valid,
    retry: false,
    gcTime: 0,
  });
  return (
    <AuthLayout>
      <h1 className="mb-2 text-2xl font-semibold">Join a company workspace</h1>
      {!valid ? (
        <p role="alert">This invitation is invalid or has expired.</p>
      ) : null}
      {invite.isLoading || (valid && loading) ? (
        <p role="status">Loading invitation…</p>
      ) : null}
      {invite.error ? (
        <ErrorPanel
          error={invite.error}
          onRetry={() => void invite.refetch()}
        />
      ) : null}
      {invite.data && user ? (
        <p>
          Sign out of your current account before accepting this invitation.
        </p>
      ) : null}
      {invite.data && !loading && !user ? (
        <InvitePhoneForm token={token} {...invite.data} />
      ) : null}
    </AuthLayout>
  );
}

function InvitePhoneForm({
  token,
  name,
  companyName,
}: {
  token: string;
  name: string;
  companyName: string;
}) {
  const router = useRouter();
  const { applySession } = useAuth();
  const [country, setCountry] = useState<CountryCode>("IN");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const readyToJoin = [sent, agreed, code.length === 6].every(Boolean);
  const form = useFieldErrors(
    {
      phone: {
        label: "Mobile number",
        required: true,
        rules: [(v: string) => validatePhone(v, country) ?? undefined],
      },
    },
    { phone },
  );

  const requestCode = async () => {
    setError(null);
    if (!form.validate()) return;
    setBusy(true);
    try {
      await authRequests.requestOtp(
        normalizePhone(phone, country),
        getDeviceId(),
      );
      setCode("");
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!readyToJoin) return;
        setBusy(true);
        setError(null);
        try {
          const session = await authRequests.acceptCompanyInvite({
            token,
            phone: normalizePhone(phone, country),
            code,
            deviceId: getDeviceId(),
            consents: await consentVersions(),
          });
          applySession(session);
          router.replace("/company");
        } catch (e) {
          setError(errorMessage(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        {name}, you have been invited to join {companyName}. Verify a phone
        number that is new to True Casting.
      </p>
      <div className="space-y-1">
        <Label htmlFor="invite-phone" required>
          Mobile number
        </Label>
        <PhoneInput
          id="invite-phone"
          country={country}
          onCountryChange={setCountry}
          value={phone}
          onChange={setPhone}
          onBlur={() => form.touch("phone")}
          error={form.errors.phone}
          disabled={sent || busy}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void requestCode()}
        >
          {sent ? "Send code again" : "Send verification code"}
        </Button>
        {sent ? (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => setSent(false)}
          >
            Change number
          </Button>
        ) : null}
      </div>
      {sent ? (
        <div className="space-y-1">
          <Label required>6-digit code</Label>
          <OtpInput value={code} onChange={setCode} disabled={busy} />
        </div>
      ) : null}
      <div className="flex gap-2 text-sm">
        <input
          type="checkbox"
          id="invite-consent"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
        />
        <Label htmlFor="invite-consent" required>
          I agree to the{" "}
          <Link href="/terms" target="_blank" className="underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" className="underline">
            Privacy Policy
          </Link>
          .
        </Label>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" loading={busy} disabled={!readyToJoin}>
        Join company
      </Button>
    </form>
  );
}
