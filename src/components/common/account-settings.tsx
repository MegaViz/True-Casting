"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
/**
 * Account settings shared by the company portal and the member area: names and
 * language, notification preferences, signed-in devices, data export and
 * account deletion (7-day grace period, re-confirmed by SMS code or password).
 */
import { GoogleButton } from "@/components/common/auth/google-button";
import { useReauth } from "@/components/common/auth/reauth-dialog";
import { Field, Section } from "@/components/common/page-parts";
import { CompactListSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Download, LogOut, Save, Trash2 } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OptionSelect } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinners";
import { Pill } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { errorMessage } from "@/lib/api/errors";
import type {
  Locale,
  NotificationCategory,
  NotificationChannel,
  NotificationPreference,
} from "@/lib/api/types";
import { MEMBER_SIGN_IN } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { getDeviceId } from "@/lib/bff-api-client";
import { formatDate, formatRelative, humanize } from "@/lib/format";
import {
  useCancelDeletion,
  useMe,
  useNotificationPreferences,
  useRecordConsent,
  useRequestDeletion,
  useRequestExport,
  useRevokeSession,
  useSaveNotificationPreferences,
  useSessions,
  useUpdateMe,
} from "@/services/account";
import { authRequests } from "@/services/auth";
import { useCompany } from "@/services/company";
import { useSaveAvailability, useTalentMe } from "@/services/talent-me";

const LANGUAGES: { value: Locale; label: string }[] = [
  { value: "en", label: "English" },
  { value: "te", label: "తెలుగు (Telugu)" },
  { value: "hi", label: "हिन्दी (Hindi)" },
];

export function AccountSection() {
  const id = useId();
  const { user } = useAuth();
  const talent = useTalentMe(user?.accountType === "TALENT");
  const company = useCompany(user?.accountType === "COMPANY");
  const update = useUpdateMe();
  const fallbackName =
    talent.data?.displayName || company.data?.representativeName || "";
  const fallbackParts = fallbackName.trim().split(/\s+/).filter(Boolean);
  const initialFirst = user?.firstName?.trim() || fallbackParts[0] || "";
  const initialLast =
    user?.lastName?.trim() ||
    (user?.firstName?.trim() ? "" : fallbackParts.slice(1).join(" ")) ||
    "";
  const [firstName, setFirstName] = useState(initialFirst);
  const [firstNameTouched, setFirstNameTouched] = useState(false);
  const [lastName, setLastName] = useState(initialLast);

  useEffect(() => {
    setFirstName(initialFirst);
    setLastName(initialLast);
  }, [initialFirst, initialLast]);

  const firstNameError =
    firstNameTouched && !firstName.trim()
      ? "Enter your first name."
      : undefined;

  return (
    <Section title="Account">
      <form
        className="space-y-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setFirstNameTouched(true);
          if (!firstName.trim()) return;
          update.mutate({
            firstName: firstName.trim(),
            lastName: lastName.trim(),
          });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={`${id}-first`}
            label="First name"
            error={firstNameError}
            required
          >
            <Input
              id={`${id}-first`}
              value={firstName}
              maxLength={100}
              onChange={(e) => setFirstName(e.target.value)}
              onBlur={() => setFirstNameTouched(true)}
            />
          </Field>
          <Field id={`${id}-last`} label="Last name">
            <Input
              id={`${id}-last`}
              value={lastName}
              maxLength={100}
              onChange={(e) => setLastName(e.target.value)}
            />
          </Field>
          <Field
            id={`${id}-phone`}
            label="Mobile number"
            hint="Used to sign in."
          >
            <Input id={`${id}-phone`} value={user?.phone ?? "—"} disabled />
          </Field>
          <Field
            id={`${id}-lang`}
            label={
              <span className="inline-flex items-center gap-1.5">
                Language
                {update.isPending && <Spinner size="xs" aria-hidden="true" />}
              </span>
            }
            hint="Notifications and emails use this language."
          >
            <OptionSelect
              id={`${id}-lang`}
              value={user?.locale ?? "en"}
              onValueChange={(locale) =>
                update.mutate({ locale: locale as Locale })
              }
              options={LANGUAGES}
            />
          </Field>
        </div>
        <div className="flex justify-end border-t border-border/70 pt-3">
          <Button type="submit" loading={update.isPending}>
            <Save className="h-4 w-4" aria-hidden />
            Save
          </Button>
        </div>
      </form>
    </Section>
  );
}

const CHANNELS: NotificationChannel[] = ["PUSH", "EMAIL", "WHATSAPP"];

/** Talent only: open profiles rank higher in relevant searches (MI-10). */
export function AvailabilitySection() {
  const { user } = useAuth();
  const talent = useTalentMe(user?.accountType === "TALENT");
  const save = useSaveAvailability();
  if (user?.accountType !== "TALENT" || !talent.data) return null;
  return (
    <Section title="Availability">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="open-to-opportunities" className="text-sm">
          <span className="block font-medium">Open to opportunities</span>
          <span className="text-muted-foreground">
            Appear higher in relevant searches.
          </span>
        </label>
        <Switch
          id="open-to-opportunities"
          checked={talent.data.openToOpportunities}
          disabled={save.isPending}
          onCheckedChange={(openToOpportunities) =>
            save.mutate({ openToOpportunities })
          }
        />
      </div>
    </Section>
  );
}

/** Talents choose whether companies see read receipts and "online" (Q-S1c). */
export function ChatPrivacySection() {
  const { user } = useAuth();
  const me = useMe(user?.accountType === "TALENT");
  const update = useUpdateMe();
  if (user?.accountType !== "TALENT" || !me.data) return null;
  return (
    <Section title="Chat privacy">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="chat-activity" className="text-sm">
          <span className="block font-medium">
            Read receipts and online status
          </span>
          <span className="text-muted-foreground">
            Let companies see when you have read their messages and when you are
            in the conversation.
          </span>
        </label>
        <Switch
          id="chat-activity"
          checked={me.data.chatActivityVisible ?? false}
          disabled={update.isPending}
          onCheckedChange={(chatActivityVisible) =>
            update.mutate({ chatActivityVisible })
          }
        />
      </div>
    </Section>
  );
}

export function NotificationSection() {
  const { user } = useAuth();
  const prefs = useNotificationPreferences();
  const save = useSaveNotificationPreferences();
  const consent = useRecordConsent();
  const [error, setError] = useState<string | null>(null);
  const noPhone = !user?.phone;
  const whatsappOn = (items: NotificationPreference[]) =>
    items.some((p) => p.channel === "WHATSAPP" && p.enabled);
  const [draft, setDraft] = useState<NotificationPreference[]>([]);

  useEffect(() => {
    if (prefs.data) setDraft(prefs.data.items);
  }, [prefs.data]);

  const categories = [
    ...new Set(draft.map((p) => p.category)),
  ] as NotificationCategory[];
  const value = (
    channel: NotificationChannel,
    category: NotificationCategory,
  ) => draft.find((p) => p.channel === channel && p.category === category);

  return (
    <Section
      id="notification-preferences"
      title="Notifications"
      description="In-app notifications are always on. Choose the other channels."
    >
      {prefs.isLoading ? (
        <CompactListSkeleton rows={3} />
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">
                Notification channels per category
              </caption>
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2 font-medium">
                    Category
                  </th>
                  {CHANNELS.map((channel) => (
                    <th key={channel} scope="col" className="py-2 font-medium">
                      {humanize(channel)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category} className="border-t border-border">
                    <th scope="row" className="py-2 text-left font-normal">
                      {humanize(category)}
                    </th>
                    {CHANNELS.map((channel) => {
                      const pref = value(channel, category);
                      return (
                        <td key={channel} className="py-2">
                          {pref ? (
                            <Switch
                              aria-label={`${humanize(category)} by ${humanize(channel)}`}
                              checked={pref.enabled}
                              disabled={channel === "WHATSAPP" && noPhone}
                              onCheckedChange={(enabled) =>
                                setDraft((current) =>
                                  current.map((p) =>
                                    p.channel === channel &&
                                    p.category === category
                                      ? { ...p, enabled }
                                      : p,
                                  ),
                                )
                              }
                            />
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {noPhone && (
            <p className="text-xs text-muted-foreground">
              WhatsApp needs a phone number on your account.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end border-t border-border/70 pt-3">
            <Button
              loading={save.isPending || consent.isPending}
              onClick={async () => {
                setError(null);
                try {
                  // WhatsApp needs a recorded opt-in; turning the last one off withdraws it.
                  const before = whatsappOn(prefs.data?.items ?? []);
                  const after = whatsappOn(draft);
                  if (after && !before)
                    await consent.mutateAsync({
                      kind: "WHATSAPP_OPT_IN",
                      granted: true,
                    });
                  if (before && !after)
                    await consent.mutateAsync({
                      kind: "WHATSAPP_OPT_IN",
                      granted: false,
                    });
                  await save.mutateAsync(draft);
                } catch (e) {
                  setError(errorMessage(e));
                }
              }}
            >
              Save preferences
            </Button>
          </div>
        </div>
      )}
    </Section>
  );
}

export function SessionsSection() {
  const router = useRouter();
  const sessions = useSessions();
  const revoke = useRevokeSession();
  const { signOutEverywhere } = useAuth();
  const [confirmAll, setConfirmAll] = useState(false);
  const [revokingFamily, setRevokingFamily] = useState<string | null>(null);

  return (
    <Section
      title="Signed-in devices"
      actions={
        <Button size="sm" variant="outline" onClick={() => setConfirmAll(true)}>
          <LogOut className="h-3.5 w-3.5" aria-hidden />
          Sign out everywhere
        </Button>
      }
    >
      {sessions.isLoading ? (
        <CompactListSkeleton rows={3} />
      ) : (
        <ul className="divide-y divide-border text-sm">
          {(sessions.data?.items ?? []).map((session) => (
            <li
              key={session.family}
              className="flex flex-wrap items-center gap-3 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate">
                  {humanize(session.clientKind)} ·{" "}
                  {session.userAgent?.slice(0, 80) ?? "Unknown device"}
                </p>
                <p className="text-xs text-muted-foreground">
                  Signed in {formatDate(session.signedInAt)} · last used{" "}
                  {formatRelative(session.lastUsedAt)}
                  {session.ip ? ` · ${session.ip}` : ""}
                </p>
              </div>
              {session.current ? (
                <Pill tone="success">This device</Pill>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  loading={revokingFamily === session.family}
                  disabled={revokingFamily === session.family}
                  onClick={async () => {
                    setRevokingFamily(session.family);
                    try {
                      await revoke.mutateAsync(session.family);
                    } finally {
                      setRevokingFamily(null);
                    }
                  }}
                >
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title="Sign out of every device?"
        description="You will need to sign in again on all devices, including this one."
        confirmLabel="Sign out everywhere"
        onConfirm={async () => {
          await signOutEverywhere();
          router.replace(MEMBER_SIGN_IN as Route);
        }}
      />
    </Section>
  );
}

export function DataSection() {
  const id = useId();
  const me = useMe();
  const { user } = useAuth();
  const exportData = useRequestExport();
  const requestDeletion = useRequestDeletion();
  const cancelDeletion = useCancelDeletion();
  const [deleting, setDeleting] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [sendingCode, setSendingCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { run } = useReauth();
  const pending = me.data?.deletion;
  // With two-factor on, deletion asks for re-authentication instead of a factor in the request.
  const reauthFactor = me.data?.deletionFactor === "REAUTH";
  const usesPhone = Boolean(user?.phone);

  return (
    <Section title="Your data">
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground">
            Get a copy of your data by email (JSON with media links, valid 7
            days).
          </p>
          <Button
            variant="outline"
            loading={exportData.isPending}
            onClick={() => exportData.mutate()}
          >
            <Download className="h-4 w-4" aria-hidden />
            Request export
          </Button>
        </div>
        <div className="border-t border-border pt-4">
          {pending ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                Your account is scheduled for deletion on{" "}
                <span className="font-medium">
                  {formatDate(pending.scheduledFor)}
                </span>
                .
              </p>
              <Button
                variant="outline"
                loading={cancelDeletion.isPending}
                onClick={() => cancelDeletion.mutate()}
              >
                Keep my account
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-muted-foreground">
                Delete your account. You have 7 days to change your mind;
                invoices are kept as the law requires.
              </p>
              <Button variant="destructive" onClick={() => setDeleting(true)}>
                <Trash2 className="h-4 w-4" aria-hidden />
                Delete account
              </Button>
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={deleting}
        onOpenChange={(open) => {
          setDeleting(open);
          setError(null);
        }}
        title="Delete your account?"
        description="Your listings close and your profile is removed after 7 days. Confirm it is you to continue."
        confirmLabel="Schedule deletion"
        destructive
        loading={requestDeletion.isPending}
        onConfirm={async () => {
          setError(null);
          try {
            await (reauthFactor
              ? run(() => requestDeletion.mutateAsync({}))
              : requestDeletion.mutateAsync(
                  usesPhone ? { otpCode: code } : { password },
                ));
            setDeleting(false);
          } catch (e) {
            if (!(e instanceof Error && e.message === "cancelled"))
              setError(errorMessage(e));
          }
        }}
      >
        {reauthFactor ? (
          <p className="text-sm text-muted-foreground">
            You will be asked to confirm with your password or code and your
            second factor.
          </p>
        ) : usesPhone ? (
          <div className="space-y-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={sendingCode}
              onClick={async () => {
                setError(null);
                setSendingCode(true);
                try {
                  if (user?.phone)
                    await authRequests.requestOtp(user.phone, getDeviceId());
                  setCodeSent(true);
                } catch (e) {
                  setError(errorMessage(e));
                } finally {
                  setSendingCode(false);
                }
              }}
            >
              {codeSent ? "Send the code again" : "Send me a code"}
            </Button>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-code`} required>
                Code sent to {user?.phone}
              </Label>
              <Input
                id={`${id}-code`}
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-password`} required>
                Password
              </Label>
              <Input
                id={`${id}-password`}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {/* Accounts created with Google have neither a phone nor a password. */}
            <GoogleButton
              onCredential={async (googleIdToken) => {
                setError(null);
                try {
                  await requestDeletion.mutateAsync({ googleIdToken });
                  setDeleting(false);
                } catch (e) {
                  setError(errorMessage(e));
                }
              }}
            />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </ConfirmDialog>
    </Section>
  );
}
