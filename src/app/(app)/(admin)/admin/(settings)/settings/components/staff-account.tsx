"use client";

/** Staff account sections for the admin settings view: profile, password and signed-in devices. */
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { DirtyActionBar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { useReauth } from "@/components/common/auth/reauth-dialog";
import { Field, Section } from "@/components/common/page-parts";
import { CompactListSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LogOut } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { QueryState } from "@/components/ui/query-state";
import { Pill } from "@/components/ui/status-badge";
import { errorMessage } from "@/lib/api/errors";
import { STAFF_SIGN_IN } from "@/lib/auth/routes";
import { useAuth } from "@/lib/auth-context";
import { formatDate, formatRelative, humanize } from "@/lib/format";
import {
  useChangePassword,
  useRevokeSession,
  useSessions,
  useUpdateMe,
} from "@/services/account";

export function StaffProfileSection() {
  const id = useId();
  const { user } = useAuth();
  const update = useUpdateMe();
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [firstNameTouched, setFirstNameTouched] = useState(false);

  useEffect(() => {
    setFirstName(user?.firstName ?? "");
    setLastName(user?.lastName ?? "");
  }, [user?.firstName, user?.lastName]);

  const savedFirst = user?.firstName ?? "";
  const savedLast = user?.lastName ?? "";
  const profileDirty = firstName !== savedFirst || lastName !== savedLast;
  const firstNameError =
    firstNameTouched && !firstName.trim()
      ? "Enter your first name."
      : undefined;

  return (
    <Section title="Profile" actions={<Pill>{user?.role}</Pill>}>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (firstName.trim())
            update.mutate({
              firstName: firstName.trim(),
              lastName: lastName.trim(),
            });
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            id={`${id}-first`}
            label="First name"
            error={firstNameError}
            required
          >
            <Input
              id={`${id}-first`}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              onBlur={() => setFirstNameTouched(true)}
            />
          </Field>
          <Field id={`${id}-last`} label="Last name">
            <Input
              id={`${id}-last`}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </Field>
        </div>
        <p className="text-sm text-muted-foreground">
          {user?.email} · two-factor authentication{" "}
          {user?.mfaEnabled ? "on" : "off"}
        </p>
        <DirtyActionBar
          dirty={profileDirty}
          submit
          saving={update.isPending}
          disabled={!firstName.trim()}
          onCancel={() => {
            setFirstName(savedFirst);
            setLastName(savedLast);
            setFirstNameTouched(false);
          }}
        />
      </form>
    </Section>
  );
}

export function StaffPasswordSection() {
  const id = useId();
  const router = useRouter();
  const { signOutEverywhere } = useAuth();
  const changePassword = useChangePassword();
  const { run } = useReauth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [currentPasswordTouched, setCurrentPasswordTouched] = useState(false);

  const passwordDirty = Boolean(currentPassword || newPassword);
  const currentPasswordError =
    currentPasswordTouched && !currentPassword
      ? "Enter your current password."
      : undefined;
  const newPasswordInlineError =
    newPassword.length > 0 && newPassword.length < 12
      ? `Use at least 12 characters (${12 - newPassword.length} more needed).`
      : undefined;

  return (
    <Section
      title="Password"
      description="Updating your password signs you out on every device."
    >
      <form
        className="space-y-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setPasswordError(null);
          if (newPassword.length < 12)
            return setPasswordError("Use at least 12 characters.");
          try {
            await run(() =>
              changePassword.mutateAsync({
                currentPassword,
                newPassword,
              }),
            );
            await signOutEverywhere().catch(() => undefined);
            router.replace(STAFF_SIGN_IN as Route);
          } catch (e) {
            if (!(e instanceof Error && e.message === "cancelled"))
              setPasswordError(errorMessage(e));
          }
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            id={`${id}-current`}
            label="Current password"
            error={currentPasswordError}
            required
          >
            <Input
              id={`${id}-current`}
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              onBlur={() => setCurrentPasswordTouched(true)}
            />
          </Field>
          <Field
            id={`${id}-new`}
            label="New password"
            error={newPasswordInlineError}
            required
          >
            <Input
              id={`${id}-new`}
              type="password"
              autoComplete="new-password"
              placeholder="At least 12 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </Field>
        </div>
        {passwordError && (
          <p role="alert" className="text-sm text-destructive">
            {passwordError}
          </p>
        )}
        <DirtyActionBar
          dirty={passwordDirty}
          submit
          saving={changePassword.isPending}
          disabled={!currentPassword || newPassword.length < 12}
          saveLabel="Save changes"
          onCancel={() => {
            setCurrentPassword("");
            setNewPassword("");
            setCurrentPasswordTouched(false);
            setPasswordError(null);
          }}
        />
      </form>
    </Section>
  );
}

export function StaffDevicesSection() {
  const router = useRouter();
  const { signOutEverywhere } = useAuth();
  const sessions = useSessions();
  const revoke = useRevokeSession();
  const [confirmSignOutAll, setConfirmSignOutAll] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [revokingFamily, setRevokingFamily] = useState<string | null>(null);

  return (
    <>
      <Section
        title="Signed-in devices"
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => setConfirmSignOutAll(true)}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden />
            Sign out everywhere
          </Button>
        }
      >
        <QueryState
          query={sessions}
          skeleton={<CompactListSkeleton rows={3} />}
        >
          {(data) => (
            <ul className="divide-y divide-border text-sm">
              {data.items.map((s) => (
                <li
                  key={s.family}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {humanize(s.clientKind)} ·{" "}
                      {s.userAgent?.slice(0, 80) ?? "Unknown"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Since {formatDate(s.signedInAt)} · last used{" "}
                      {formatRelative(s.lastUsedAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 justify-end">
                    {s.current ? (
                      <Pill tone="success">This device</Pill>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={revokingFamily === s.family}
                        disabled={revokingFamily === s.family}
                        onClick={async () => {
                          setRevokingFamily(s.family);
                          try {
                            await revoke.mutateAsync(s.family);
                          } finally {
                            setRevokingFamily(null);
                          }
                        }}
                      >
                        Sign out
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </Section>
      <ConfirmDialog
        open={confirmSignOutAll}
        onOpenChange={(next) => {
          if (!signingOutAll) setConfirmSignOutAll(next);
        }}
        title="Sign out of every device?"
        description="You will need to sign in again on all devices, including this one."
        confirmLabel="Sign out everywhere"
        destructive
        loading={signingOutAll}
        onConfirm={async () => {
          setSigningOutAll(true);
          try {
            await signOutEverywhere();
            router.replace(STAFF_SIGN_IN as Route);
          } finally {
            setSigningOutAll(false);
          }
        }}
      />
    </>
  );
}
