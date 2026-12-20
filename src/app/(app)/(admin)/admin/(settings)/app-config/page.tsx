"use client";

import { email, length, pattern } from "@truecasting/validation";
/**
 * App controls (Super Admin): feature switches, maintenance mode, forced app
 * updates and grievance officer. Save/Cancel appear on the right only when modified.
 */
import { useEffect, useId, useMemo, useState } from "react";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import { DirtyActionBar } from "@/app/(app)/(admin)/admin/components/admin-ui";
import { Field, PageTitle, Section } from "@/components/common/page-parts";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { QueryState } from "@/components/ui/query-state";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { FeatureFlags } from "@/lib/api/types";
import { useFieldErrors } from "@/lib/validation/use-field-errors";
import { useAppConfig } from "@/services/catalog";
import { useAdminAppConfig, useSaveAppConfig } from "@/services/platform";

const FLAGS: { key: keyof FeatureFlags; label: string; hint: string }[] = [
  {
    key: "phoneLogin",
    label: "Phone sign-in",
    hint: "Off: members cannot request a sign-in code.",
  },
  {
    key: "googleLogin",
    label: "Google sign-in",
    hint: "Stays off until a Google client is configured.",
  },
  {
    key: "purchases",
    label: "Purchases",
    hint: "Stays off until a payment provider is configured.",
  },
  {
    key: "featuredListings",
    label: "Featured posts",
    hint: "Lets companies feature and boost live posts.",
  },
  {
    key: "emailNotifications",
    label: "Email notifications",
    hint: "Off also stops the daily staff summary.",
  },
  {
    key: "maintenance",
    label: "Maintenance mode",
    hint: "Members are locked out of the web and the apps; staff keep working.",
  },
];
const VERSION = /^\d+\.\d+\.\d+$/;

function Editor() {
  const id = useId();
  const config = useAdminAppConfig();
  const effective = useAppConfig();
  const save = useSaveAppConfig();
  const [android, setAndroid] = useState("");
  const [ios, setIos] = useState("");
  const [message, setMessage] = useState("");
  const [officerName, setOfficerName] = useState("");
  const [officerEmail, setOfficerEmail] = useState("");
  /** Only the switches the admin touched; the rest keep their environment default. */
  const [changed, setChanged] = useState<Partial<FeatureFlags>>({});
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const c = config.data;
    if (!c) return;
    setAndroid(c.min_version_android ?? "");
    setIos(c.min_version_ios ?? "");
    setMessage(c.maintenance_message ?? "");
    setOfficerName(c.grievance_officer?.name ?? "");
    setOfficerEmail(c.grievance_officer?.email ?? "");
    setChanged({});
  }, [config.data]);

  const savedValueOf = (key: keyof FeatureFlags) =>
    config.data?.feature_flags?.[key] ??
    effective.data?.featureFlags[key] ??
    false;

  const isOn = (key: keyof FeatureFlags) => changed[key] ?? savedValueOf(key);

  const form = useFieldErrors(
    {
      android: {
        label: "Android version",
        rules: [pattern(VERSION, "Use a version like 1.4.0.")],
      },
      ios: {
        label: "iOS version",
        rules: [pattern(VERSION, "Use a version like 1.4.0.")],
      },
      officerName: {
        label: "Name",
        rules: [length("Name", { max: 120 })],
      },
      officerEmail: { label: "Email", rules: [email()] },
      message: {
        label: "Maintenance message",
        rules: [length("Maintenance message", { max: 500 })],
      },
    },
    { android, ios, officerName, officerEmail, message },
  );

  const isDirty = useMemo(() => {
    const c = config.data;
    if (!c) return false;
    const textDirty =
      android !== (c.min_version_android ?? "") ||
      ios !== (c.min_version_ios ?? "") ||
      message !== (c.maintenance_message ?? "") ||
      officerName !== (c.grievance_officer?.name ?? "") ||
      officerEmail !== (c.grievance_officer?.email ?? "");
    const flagsDirty = FLAGS.some(
      (f) =>
        changed[f.key] !== undefined &&
        changed[f.key] !==
          (c.feature_flags?.[f.key] ??
            effective.data?.featureFlags[f.key] ??
            false),
    );
    return textDirty || flagsDirty;
  }, [
    config.data,
    effective.data,
    android,
    ios,
    message,
    officerName,
    officerEmail,
    changed,
  ]);

  const resetAll = () => {
    const c = config.data;
    if (!c) return;
    setAndroid(c.min_version_android ?? "");
    setIos(c.min_version_ios ?? "");
    setMessage(c.maintenance_message ?? "");
    setOfficerName(c.grievance_officer?.name ?? "");
    setOfficerEmail(c.grievance_officer?.email ?? "");
    setChanged({});
    setError(null);
    form.reset();
  };

  return (
    <QueryState query={config}>
      {(stored) => (
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            if (form.validate()) setConfirm(true);
          }}
        >
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Section title="Feature switches">
              <ul className="divide-y divide-border/70">
                {FLAGS.map((flag) => (
                  <li
                    key={flag.key}
                    className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <label
                        htmlFor={`${id}-${flag.key}`}
                        className="text-sm font-medium"
                      >
                        {flag.label}
                      </label>
                      <p className="text-xs text-muted-foreground">
                        {flag.hint}
                      </p>
                    </div>
                    <Switch
                      id={`${id}-${flag.key}`}
                      checked={isOn(flag.key)}
                      disabled={!effective.data}
                      onCheckedChange={(value) =>
                        setChanged((current) => ({
                          ...current,
                          [flag.key]: value,
                        }))
                      }
                    />
                  </li>
                ))}
              </ul>
            </Section>

            <div className="space-y-4">
              <Section title="Maintenance message">
                <Textarea
                  rows={3}
                  maxLength={500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Optional notice displayed during maintenance mode"
                  aria-label="Maintenance message"
                  {...form.field("message")}
                />
              </Section>
              <Section
                title="Minimum app versions"
                description="Older apps must update before they can be used. Leave empty to allow every version."
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    id={`${id}-android`}
                    label="Android"
                    error={form.errors.android}
                  >
                    <Input
                      id={`${id}-android`}
                      placeholder="1.0.0"
                      value={android}
                      onChange={(e) => setAndroid(e.target.value.trim())}
                      onBlur={() => form.touch("android")}
                    />
                  </Field>
                  <Field id={`${id}-ios`} label="iOS" error={form.errors.ios}>
                    <Input
                      id={`${id}-ios`}
                      placeholder="1.0.0"
                      value={ios}
                      onChange={(e) => setIos(e.target.value.trim())}
                      onBlur={() => form.touch("ios")}
                    />
                  </Field>
                </div>
              </Section>
              <Section
                title="Grievance officer"
                description="Published on the legal pages and in the apps."
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    id={`${id}-oname`}
                    label="Name"
                    error={form.errors.officerName}
                  >
                    <Input
                      id={`${id}-oname`}
                      maxLength={120}
                      value={officerName}
                      onChange={(e) => setOfficerName(e.target.value)}
                      onBlur={() => form.touch("officerName")}
                    />
                  </Field>
                  <Field
                    id={`${id}-oemail`}
                    label="Email"
                    error={form.errors.officerEmail}
                  >
                    <Input
                      id={`${id}-oemail`}
                      type="email"
                      value={officerEmail}
                      onChange={(e) => setOfficerEmail(e.target.value.trim())}
                      onBlur={() => form.touch("officerEmail")}
                    />
                  </Field>
                </div>
              </Section>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DirtyActionBar dirty={isDirty} sticky submit onCancel={resetAll} />

          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title="Apply these changes?"
            description={
              changed.maintenance
                ? "Maintenance mode locks every member out until you turn it off."
                : "Changes reach the web and the apps within a minute."
            }
            confirmLabel="Save changes"
            destructive={Boolean(changed.maintenance)}
            loading={save.isPending}
            onConfirm={async () => {
              await save.mutateAsync({
                min_version_android: android || null,
                min_version_ios: ios || null,
                maintenance_message: message.trim() || null,
                grievance_officer: officerEmail
                  ? {
                      email: officerEmail,
                      ...(officerName.trim()
                        ? { name: officerName.trim() }
                        : {}),
                    }
                  : null,
                // The API replaces the whole override object.
                ...(Object.keys(changed).length
                  ? { feature_flags: { ...stored.feature_flags, ...changed } }
                  : {}),
              });
              setChanged({});
              setConfirm(false);
            }}
          />
        </form>
      )}
    </QueryState>
  );
}

export default function AppConfigPage() {
  return (
    <RequirePermission permission="app_config.manage">
      <div className="space-y-4">
        <PageTitle
          title="App controls"
          description="Switch features on or off for the website and both mobile apps."
        />
        <Editor />
      </div>
    </RequirePermission>
  );
}
