"use client";

/**
 * Admin team: "Team accounts" (staff, invitations, role assignment,
 * deactivation, paginated accounts table) and "Roles & permissions".
 */
import type { ColumnDef } from "@tanstack/react-table";
import { useId, useMemo, useState } from "react";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import {
  AdminToolbar,
  DirtyActionBar,
} from "@/app/(app)/(admin)/admin/components/admin-ui";
import { useReauth } from "@/components/common/auth/reauth-dialog";
import {
  Field,
  PageTitle,
  Section,
  StatCard,
} from "@/components/common/page-parts";
import {
  RolesSkeleton,
  TeamAccountsSkeleton,
} from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable } from "@/components/ui/data-table";
import {
  Ban,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { QueryState } from "@/components/ui/query-state";
import { OptionSelect } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinners";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { Switch } from "@/components/ui/switch";
import { TabBar } from "@/components/ui/tab-bar";
import { errorMessage } from "@/lib/api/errors";
import type { AdminSection, StaffMember, StaffRoleRow } from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import { formatDate, formatRelative } from "@/lib/format";
import { emailFieldError } from "@/lib/utils";
import {
  useResetMfa,
  useSecurityPolicy,
  useSetSecurityPolicy,
  useStaffRoleActions,
  useStaffRoles,
  useTeam,
  useTeamActions,
} from "@/services/admin";

const SECTIONS: { value: AdminSection; label: string }[] = [
  { value: "dashboard", label: "Dashboard" },
  { value: "verifications", label: "Verifications" },
  { value: "listings", label: "Listings" },
  { value: "reports", label: "Reports & Flags" },
  { value: "users", label: "Users" },
  { value: "payments", label: "Payments" },
  { value: "pricing", label: "Pricing & Plans" },
  { value: "analytics", label: "Analytics" },
  { value: "support", label: "Support inbox" },
  { value: "settings", label: "Settings" },
];

type Tab = "accounts" | "roles";

function TeamAccounts() {
  const id = useId();
  const { user } = useAuth();
  const team = useTeam();
  const roles = useStaffRoles();
  const { invite, revokeInvite, changeRole, deactivate, restore } =
    useTeamActions();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [restoring, setRestoring] = useState<StaffMember | null>(null);
  const [resetting, setResetting] = useState<StaffMember | null>(null);
  const resetMfa = useResetMfa("team");
  const { run } = useReauth();

  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [roleId, setRoleId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<StaffMember | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [changingRoleId, setChangingRoleId] = useState<string | null>(null);

  const emailError = emailFieldError(email, {
    required: emailTouched,
    label: "work email",
  });
  const roleOptions = useMemo(() => {
    const items = roles.data?.items ?? [];
    if (items.length > 0) {
      return items.map((r) => ({ value: r.id, label: r.name }));
    }
    return [
      { value: "__role:Admin", label: "Super Admin" },
      { value: "__role:Support", label: "Support Moderator" },
    ];
  }, [roles.data]);

  const inviteDirty = Boolean(email.trim() || roleId);

  const filteredMembers = useMemo(() => {
    const items = team.data?.items ?? [];
    const q = search.trim().toLowerCase();
    return items.filter((m) => {
      const text =
        `${m.firstName} ${m.lastName} ${m.username} ${m.email ?? ""}`.toLowerCase();
      return (
        text.includes(q) &&
        (!roleFilter || m.staffRole?.id === roleFilter) &&
        (!statusFilter ||
          (statusFilter === "ACTIVE") === (m.status === "ACTIVE"))
      );
    });
  }, [team.data, search, roleFilter, statusFilter]);

  const columns = useMemo<ColumnDef<StaffMember, unknown>[]>(
    () => [
      {
        id: "member",
        header: "Member",
        cell: ({ row }) => {
          const member = row.original;
          const self = member.id === user?.id;
          const name =
            [member.firstName, member.lastName].filter(Boolean).join(" ") ||
            member.username;
          return (
            <div className="min-w-44">
              <p className="font-medium text-foreground">
                {name}
                {self && (
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                    (you)
                  </span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                {member.email} · last active {formatRelative(member.lastSeenAt)}
              </p>
            </div>
          );
        },
      },
      {
        id: "mfa",
        header: "Security",
        cell: ({ row }) => {
          const member = row.original;
          return (
            <div className="flex flex-wrap items-center gap-1">
              <Pill tone={member.mfaEnabledAt ? "success" : "warning"}>
                {member.mfaEnabledAt
                  ? (member.mfaMethod ?? "TOTP") === "EMAIL"
                    ? "Email code"
                    : "Authenticator"
                  : "2FA off"}
              </Pill>
              {member.mfaLockedUntil &&
                new Date(member.mfaLockedUntil) > new Date() && (
                  <Pill tone="warning">Locked</Pill>
                )}
            </div>
          );
        },
      },
      {
        id: "role",
        header: "Role",
        cell: ({ row }) => {
          const member = row.original;
          const self = member.id === user?.id;
          const name =
            [member.firstName, member.lastName].filter(Boolean).join(" ") ||
            member.username;
          return (
            <div className="flex items-center gap-1.5">
              {changingRoleId === member.id && (
                <Spinner size="xs" aria-label="Updating role" />
              )}
              <OptionSelect
                value={member.staffRole?.id ?? ""}
                placeholder={
                  member.role === "Admin" ? "Super Admin" : "No role"
                }
                onValueChange={async (next) => {
                  setChangingRoleId(member.id);
                  try {
                    await changeRole.mutateAsync({
                      id: member.id,
                      staffRoleId: next,
                    });
                  } finally {
                    setChangingRoleId(null);
                  }
                }}
                options={roleOptions}
                disabled={
                  self ||
                  member.status !== "ACTIVE" ||
                  changingRoleId === member.id
                }
                aria-label={`Role of ${name}`}
                className="w-44"
              />
            </div>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => {
          const member = row.original;
          const self = member.id === user?.id;
          return (
            <div className="flex items-center justify-end gap-1">
              {!self && member.status !== "ACTIVE" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRestoring(member)}
                >
                  Restore access
                </Button>
              )}
              {!self && member.mfaEnabledAt && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setResetting(member)}
                >
                  Reset 2FA
                </Button>
              )}
              {!self && member.status === "ACTIVE" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setRemoving(member)}
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden />
                  Deactivate
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [user?.id, changingRoleId, roleOptions, changeRole],
  );

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4 xl:sticky xl:top-14">
        <SecurityPolicySection />
        <Section
          title="Create admin account"
          description="Staff must turn on two-factor authentication before using the panel. The invitation link is valid for 72 hours."
        >
          <form
            className="space-y-3"
            noValidate
            onSubmit={async (event) => {
              event.preventDefault();
              setError(null);
              setEmailTouched(true);
              const emErr = emailFieldError(email, {
                required: true,
                label: "work email",
              });
              if (emErr) return;
              if (!roleId) return setError("Choose a role.");
              try {
                await invite.mutateAsync(
                  roleId.startsWith("__role:")
                    ? {
                        email: email.trim(),
                        role: roleId.slice("__role:".length) as
                          | "Admin"
                          | "Support",
                      }
                    : {
                        email: email.trim(),
                        staffRoleId: roleId,
                      },
                );
                setEmail("");
                setRoleId("");
                setEmailTouched(false);
              } catch (e) {
                setError(errorMessage(e));
              }
            }}
          >
            <Field
              id={`${id}-email`}
              label="Work email"
              error={emailError}
              required
            >
              <Input
                id={`${id}-email`}
                type="email"
                placeholder="colleague@company.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                }}
                onBlur={() => setEmailTouched(true)}
              />
            </Field>
            <Field id={`${id}-role`} label="Role" required>
              <OptionSelect
                id={`${id}-role`}
                value={roleId}
                onValueChange={(value) => {
                  setRoleId(value);
                  setError(null);
                }}
                options={roleOptions}
                placeholder="Choose a role"
              />
            </Field>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DirtyActionBar
              dirty={inviteDirty}
              submit
              saving={invite.isPending}
              saveLabel="Send invite"
              hint="72h invitation link"
              onCancel={() => {
                setEmail("");
                setRoleId("");
                setEmailTouched(false);
                setError(null);
              }}
            />
          </form>
        </Section>
      </div>

      <div className="min-w-0 space-y-4">
        <QueryState query={team} skeleton={<TeamAccountsSkeleton />}>
          {(data) => (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="Active admins"
                  value={data.items.filter((m) => m.status === "ACTIVE").length}
                />
                <StatCard
                  label="Super Admins"
                  value={data.items.filter((m) => m.role === "Admin").length}
                />
                <StatCard
                  label="Suspended access"
                  value={data.items.filter((m) => m.status !== "ACTIVE").length}
                />
              </div>

              {data.invites.length > 0 && (
                <Section title="Pending invitations">
                  <ul className="divide-y divide-border text-sm">
                    {data.invites.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          <span className="font-medium">{item.email}</span>
                          <Pill>{item.staffRole?.name ?? item.role}</Pill>
                          <span className="text-xs text-muted-foreground">
                            expires {formatDate(item.expiresAt)}
                          </span>
                        </div>
                        <div className="flex justify-end">
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={revokingId === item.id}
                            disabled={revokingId === item.id}
                            onClick={async () => {
                              setRevokingId(item.id);
                              try {
                                await revokeInvite.mutateAsync(item.id);
                              } finally {
                                setRevokingId(null);
                              }
                            }}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden />
                            Revoke
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              <div className="space-y-3">
                <AdminToolbar
                  hasActiveFilters={Boolean(
                    search.trim() || roleFilter || statusFilter,
                  )}
                  onResetFilters={() => {
                    setSearch("");
                    setRoleFilter("");
                    setStatusFilter("");
                  }}
                >
                  <Input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or email"
                    aria-label="Search admin accounts"
                    icon={<Search className="h-4 w-4" aria-hidden />}
                    wrapperClassName="w-full sm:w-64"
                  />
                  <OptionSelect
                    value={roleFilter}
                    onValueChange={setRoleFilter}
                    options={[
                      { value: "", label: "All roles" },
                      ...roleOptions,
                    ]}
                    aria-label="Role"
                    className="sm:w-44"
                  />
                  <OptionSelect
                    value={statusFilter}
                    onValueChange={setStatusFilter}
                    options={[
                      { value: "", label: "Any status" },
                      { value: "ACTIVE", label: "Active" },
                      { value: "SUSPENDED", label: "Suspended access" },
                    ]}
                    aria-label="Status"
                    className="sm:w-44"
                  />
                </AdminToolbar>

                <DataTable
                  caption="Admin accounts"
                  columns={columns}
                  data={filteredMembers}
                  paginate={{ defaultPageSize: 10 }}
                  getRowId={(row) => row.id}
                  empty={{
                    title: "No admin accounts match",
                    description: "Try clearing or adjusting your filters.",
                    illustration: "people",
                  }}
                />
              </div>
            </>
          )}
        </QueryState>
      </div>

      <ConfirmDialog
        open={restoring !== null}
        onOpenChange={(o) => !o && setRestoring(null)}
        title={`Restore access for ${restoring?.email}?`}
        description="They can sign in again with their current role."
        confirmLabel="Restore access"
        tone="success"
        reason={{ label: "Reason" }}
        loading={restore.isPending}
        onConfirm={async (reason) => {
          if (restoring)
            await restore.mutateAsync({ id: restoring.id, reason });
          setRestoring(null);
        }}
      />
      <ConfirmDialog
        open={resetting !== null}
        onOpenChange={(o) => !o && setResetting(null)}
        title={`Reset two-factor for ${resetting?.email}?`}
        description="Their password is replaced, every session ends and a reset link is emailed. They set up two-factor again. Super Admins are notified, and your reason is kept in the audit log."
        confirmLabel="Reset two-factor"
        destructive
        reason={{ label: "Reason" }}
        loading={resetMfa.isPending}
        onConfirm={async (reason) => {
          if (resetting)
            await run(() => resetMfa.mutateAsync({ id: resetting.id, reason }));
          setResetting(null);
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Deactivate ${removing?.email}?`}
        description="Their sessions end immediately. At least one active Super Admin must remain."
        confirmLabel="Deactivate"
        destructive
        reason={{ label: "Reason" }}
        loading={deactivate.isPending}
        onConfirm={async (reason) => {
          if (removing)
            await deactivate.mutateAsync({ id: removing.id, reason });
          setRemoving(null);
        }}
      />
    </div>
  );
}

/** Require two-factor for Super Admins. The environment is a floor the panel cannot loosen. */
function SecurityPolicySection() {
  const policy = useSecurityPolicy();
  const save = useSetSecurityPolicy();
  const { run } = useReauth();
  const forced = policy.data?.envForced ?? false;
  const on = forced || (policy.data?.superAdminMfaRequired ?? false);
  return (
    <Section
      title="Two-factor policy"
      description="Super Admins must use an authenticator app. Email codes are not accepted for them."
    >
      <div className="flex items-start justify-between gap-3 text-sm">
        <div className="space-y-0.5">
          <p className="font-medium">Require two-factor for Super Admins</p>
          <p className="text-xs text-muted-foreground">
            {forced
              ? "Required for all staff by the server configuration. It cannot be turned off here."
              : "Super Admins without an authenticator are sent to set one up on their next request."}
          </p>
        </div>
        <Switch
          checked={on}
          disabled={forced || policy.isLoading || save.isPending}
          aria-label="Require two-factor for Super Admins"
          onCheckedChange={(next) =>
            run(() => save.mutateAsync({ superAdminMfaRequired: next })).catch(
              () => undefined,
            )
          }
        />
      </div>
    </Section>
  );
}

function RoleEditor({ role }: { role: StaffRoleRow }) {
  const id = useId();
  const { update, remove } = useStaffRoleActions();
  const initialSections = useMemo(
    () => role.sections.filter((s) => s !== "team"),
    [role.sections],
  );
  const [name, setName] = useState(role.name);
  const [sections, setSections] = useState<AdminSection[]>(initialSections);
  const [error, setError] = useState<string | null>(null);

  const toggle = (section: AdminSection, on: boolean) =>
    setSections((current) =>
      on ? [...current, section] : current.filter((s) => s !== section),
    );

  const isDirty = useMemo(() => {
    if (role.isSystem) return false;
    if (name !== role.name) return true;
    if (sections.length !== initialSections.length) return true;
    const set = new Set<AdminSection>(initialSections);
    return sections.some((s) => !set.has(s));
  }, [role.isSystem, role.name, name, sections, initialSections]);

  return (
    <Section
      title="Role permissions"
      description={
        role.isSystem
          ? "Super Admin always has access to every section."
          : "Choose which admin sections people with this role can open and manage."
      }
      actions={
        !role.isSystem ? (
          <Button
            size="sm"
            variant="ghost"
            loading={remove.isPending}
            disabled={role.members > 0}
            title={role.members > 0 ? "Reassign its members first" : undefined}
            onClick={async () => {
              setError(null);
              try {
                await remove.mutateAsync(role.id);
              } catch (e) {
                setError(errorMessage(e));
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
            Delete role
          </Button>
        ) : null
      }
    >
      <div className="space-y-4">
        <Field
          id={`${id}-name`}
          label="Role name"
          error={
            !role.isSystem && name.trim().length === 0
              ? "Role name cannot be empty."
              : undefined
          }
        >
          <Input
            id={`${id}-name`}
            value={name}
            disabled={role.isSystem}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {SECTIONS.map((section) => (
            <li
              key={section.value}
              className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm"
            >
              <label htmlFor={`${id}-${section.value}`}>{section.label}</label>
              <Switch
                id={`${id}-${section.value}`}
                checked={role.isSystem || sections.includes(section.value)}
                disabled={role.isSystem}
                onCheckedChange={(on) => toggle(section.value, on)}
              />
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DirtyActionBar
          dirty={isDirty}
          saving={update.isPending}
          disabled={name.trim().length === 0}
          onCancel={() => {
            setName(role.name);
            setSections(initialSections);
            setError(null);
          }}
          onSave={async () => {
            setError(null);
            try {
              await update.mutateAsync({ id: role.id, name, sections });
            } catch (e) {
              setError(errorMessage(e));
            }
          }}
        />
      </div>
    </Section>
  );
}

function Roles() {
  const roles = useStaffRoles();
  const { create } = useStaffRoleActions();
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <QueryState query={roles} skeleton={<RolesSkeleton />}>
      {(data) => {
        const current =
          data.items.find((r) => r.id === selected) ?? data.items[0];
        return (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Section
              title="Defined roles"
              actions={
                <Button
                  size="sm"
                  variant="outline"
                  loading={create.isPending}
                  onClick={async () => {
                    setError(null);
                    try {
                      const made = await create.mutateAsync({
                        name: `New role ${data.items.length + 1}`,
                        sections: ["dashboard", "settings"],
                      });
                      setSelected(made.id);
                    } catch (e) {
                      setError(errorMessage(e));
                    }
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  Create new role
                </Button>
              }
            >
              <ul className="space-y-2">
                {data.items.map((role) => (
                  <li key={role.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(role.id)}
                      aria-pressed={current?.id === role.id}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${
                        current?.id === role.id
                          ? "border-brand bg-brand/[0.04]"
                          : "border-border hover:bg-surface-raised/60"
                      }`}
                    >
                      <span>
                        <span className="block font-medium">{role.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {role.sections.length} sections
                        </span>
                      </span>
                      <Pill>{role.members} accounts</Pill>
                    </button>
                  </li>
                ))}
              </ul>
              {error && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {error}
                </p>
              )}
            </Section>
            {current && <RoleEditor key={current.id} role={current} />}
          </div>
        );
      }}
    </QueryState>
  );
}

function Team() {
  const [tab, setTab] = useState<Tab>("accounts");
  return (
    <div className="space-y-4">
      <PageTitle
        title="Admin Team"
        description="Create admin accounts, define reusable roles and control exactly which sections each role can access."
      />
      <TabBar
        label="Admin team"
        value={tab}
        onChange={setTab}
        items={[
          {
            value: "accounts",
            label: "Team accounts",
            icon: <Users className="h-4 w-4" aria-hidden />,
          },
          {
            value: "roles",
            label: "Roles & permissions",
            icon: <ShieldCheck className="h-4 w-4" aria-hidden />,
          },
        ]}
      />
      {tab === "accounts" ? <TeamAccounts /> : <Roles />}
    </div>
  );
}

export default function TeamPage() {
  return (
    <RequirePermission permission="team.manage">
      <Team />
    </RequirePermission>
  );
}
