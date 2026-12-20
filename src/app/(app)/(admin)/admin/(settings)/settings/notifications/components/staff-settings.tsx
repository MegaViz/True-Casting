"use client";

import { email as emailRule, pattern } from "@truecasting/validation";
/** Staff contact details (phone, work email with confirmation code) and email alert switches. */
import { useEffect, useId, useState } from "react";
import { DirtyActionBar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { useReauth } from "@/components/common/auth/reauth-dialog";
import { Field, Section } from "@/components/common/page-parts";
import { Input } from "@/components/ui/input";
import { QueryState } from "@/components/ui/query-state";
import { FormSkeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { errorMessage } from "@/lib/api/errors";
import type { NotificationCategory } from "@/lib/api/types";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import {
  useNotificationPreferences,
  useSaveNotificationPreferences,
} from "@/services/account";
import {
  useConfirmStaffEmail,
  useStaffProfile,
  useStartStaffEmail,
  useUpdateStaffPhone,
} from "@/services/admin";

const STAFF_ALERTS: { category: NotificationCategory; label: string }[] = [
  { category: "STAFF_VERIFICATION", label: "Verifications waiting for review" },
  { category: "STAFF_LISTING", label: "Posts submitted for review" },
  { category: "STAFF_REPORT", label: "High-priority reports and appeals" },
  { category: "STAFF_PAYMENT", label: "Failed payments and large purchases" },
  { category: "STAFF_SUMMARY", label: "Daily summary at 9 AM" },
];

const E164 = /^\+[1-9]\d{7,14}$/;

export function StaffContact() {
  const id = useId();
  const profile = useStaffProfile();
  const savePhone = useUpdateStaffPhone();
  const startEmail = useStartStaffEmail();
  const confirmEmail = useConfirmStaffEmail();
  const [phone, setPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailForm = useFieldErrors(
    {
      newEmail: {
        label: "New work email",
        required: !codeSent,
        rules: [emailRule()],
      },
      code: {
        label: "Code",
        required: codeSent,
        rules: [pattern(/^\d{6}$/, "Enter the 6-digit code from the email.")],
      },
    },
    { newEmail: codeSent ? "" : newEmail, code: codeSent ? code : "" },
  );

  const savedPhone = profile.data?.phone ?? "";
  useEffect(() => {
    setPhone(savedPhone);
  }, [savedPhone]);

  const phoneValue = phone.replace(/\s/g, "");
  const phoneError =
    phoneValue && !E164.test(phoneValue)
      ? "Use the international format, for example +919876543210."
      : undefined;
  const phoneDirty = profile.data !== undefined && phone !== savedPhone;
  const emailDirty = codeSent || newEmail.trim().length > 0;
  const { run } = useReauth();

  return (
    <Section title="Contact details">
      <QueryState query={profile} skeleton={<FormSkeleton rows={3} />}>
        {(data) => (
          <div className="space-y-5">
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (!phoneError) savePhone.mutate(phoneValue || null);
              }}
            >
              <Field id={`${id}-phone`} label="Phone" error={phoneError}>
                <Input
                  id={`${id}-phone`}
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91…"
                />
              </Field>
              <DirtyActionBar
                dirty={phoneDirty}
                submit
                saving={savePhone.isPending}
                disabled={Boolean(phoneError)}
                onCancel={() => setPhone(savedPhone)}
              />
            </form>

            <form
              className="space-y-3 border-t border-border/70 pt-4"
              noValidate
              onSubmit={async (event) => {
                event.preventDefault();
                setError(null);
                if (!emailForm.validate()) return;
                try {
                  // A lapsed re-authentication opens the confirm dialog, then retries once.
                  if (!codeSent) {
                    await run(() =>
                      startEmail.mutateAsync({ newEmail: newEmail.trim() }),
                    );
                    setCodeSent(true);
                  } else {
                    await run(() => confirmEmail.mutateAsync(code));
                    setCodeSent(false);
                    setNewEmail("");
                    setCode("");
                  }
                } catch (e) {
                  if (!(e instanceof Error && e.message === "cancelled"))
                    setError(errorMessage(e));
                }
              }}
            >
              <p className="text-sm">
                Work email: <span className="font-medium">{data.email}</span>
              </p>
              {!codeSent ? (
                <Field
                  id={`${id}-email`}
                  label="New work email"
                  error={emailForm.errors.newEmail}
                >
                  <Input
                    id={`${id}-email`}
                    type="email"
                    autoComplete="email"
                    placeholder="Enter new work email to change"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    onBlur={() => {
                      if (newEmail.trim()) emailForm.touch("newEmail");
                    }}
                  />
                </Field>
              ) : (
                <Field
                  id={`${id}-code`}
                  label="Code sent to the new address"
                  hint="It expires after 15 minutes."
                  required
                  error={emailForm.errors.code}
                >
                  <Input
                    id={`${id}-code`}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => emailForm.touch("code")}
                  />
                </Field>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <DirtyActionBar
                dirty={emailDirty}
                submit
                saving={
                  codeSent ? confirmEmail.isPending : startEmail.isPending
                }
                saveLabel={codeSent ? "Save changes" : "Send code"}
                hint={
                  codeSent
                    ? "Enter the 6-digit verification code"
                    : "Verification code will be sent"
                }
                onCancel={() => {
                  setCodeSent(false);
                  setNewEmail("");
                  setCode("");
                  setError(null);
                  emailForm.reset();
                }}
              />
              <p className="text-xs text-muted-foreground">
                Your other sessions are signed out after the change, and the old
                address gets a notice.
              </p>
            </form>
          </div>
        )}
      </QueryState>
    </Section>
  );
}

export function StaffAlerts() {
  const prefs = useNotificationPreferences();
  const save = useSaveNotificationPreferences();
  return (
    <Section
      id="notification-preferences"
      title="Email alerts"
      description="Alerts always appear under the bell. These switches control email."
    >
      <QueryState query={prefs} skeleton={<FormSkeleton rows={5} />}>
        {(data) => {
          const on = (category: NotificationCategory) =>
            data.items.find(
              (p) => p.category === category && p.channel === "EMAIL",
            )?.enabled ?? true;
          return (
            <ul className="space-y-3">
              {STAFF_ALERTS.map((alert) => (
                <li
                  key={alert.category}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <label htmlFor={`alert-${alert.category}`}>
                    {alert.label}
                  </label>
                  <Switch
                    id={`alert-${alert.category}`}
                    checked={on(alert.category)}
                    disabled={save.isPending}
                    onCheckedChange={(enabled) =>
                      save.mutate([
                        { channel: "EMAIL", category: alert.category, enabled },
                      ])
                    }
                  />
                </li>
              ))}
            </ul>
          );
        }}
      </QueryState>
    </Section>
  );
}
