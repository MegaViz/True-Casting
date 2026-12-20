"use client";

/**
 * Member 360° (audited): profile, verification, listings, applications,
 * threads, reports, ledger, sessions and moderation history, with warn /
 * suspend / block / reactivate / revoke sessions (reason required).
 */
import type { Route } from "next";
import Link from "next/link";
import { useParams } from "next/navigation";
import { type ReactNode, useId, useState } from "react";
import {
  RequirePermission,
  useAdminPermissions,
} from "@/app/(app)/(admin)/admin/components/admin-context";
import { MemberActivityLog } from "@/app/(app)/(admin)/admin/users/[id]/components/member-activity";
import { useReauth } from "@/components/common/auth/reauth-dialog";
import {
  DefinitionList,
  PageHeaderActions,
  Section,
} from "@/components/common/page-parts";
import { AdminUserDetailSkeleton } from "@/components/common/skeletons";
import { MemberChatDrawer } from "@/components/common/support/team-chat";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  AlertTriangle,
  Ban,
  Check,
  Clock,
  Coins,
  Flag,
  FolderKanban,
  LogOut,
  MessageSquare,
  MonitorSmartphone,
  RotateCcw,
  Shield,
  User,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NameAvatar } from "@/components/ui/name-avatar";
import { QueryState } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { TabBar } from "@/components/ui/tab-bar";
import type { AdminUserDetail } from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import {
  formatDate,
  formatDateTime,
  formatPaise,
  formatRelative,
  humanize,
} from "@/lib/format";
import { RATE_CARD_FORM } from "@/lib/rate-card";
import {
  type UserAction,
  useAdminUser,
  useResetMfa,
  useUserAction,
} from "@/services/admin";
import { catalogLookups, useCatalog } from "@/services/catalog";

const ACTIONS: {
  action: UserAction;
  label: string;
  destructive?: boolean;
  tone?: "default" | "success" | "destructive" | "warning";
  icon: typeof AlertTriangle;
  when: (s: string) => boolean;
}[] = [
  {
    action: "warn",
    label: "Warn",
    tone: "warning",
    icon: AlertTriangle,
    when: (s) => s === "ACTIVE",
  },
  {
    action: "suspend",
    label: "Suspend",
    destructive: true,
    tone: "destructive",
    icon: Clock,
    when: (s) => s === "ACTIVE",
  },
  {
    action: "block",
    label: "Block",
    destructive: true,
    tone: "destructive",
    icon: Ban,
    when: (s) => s === "ACTIVE" || s === "SUSPENDED",
  },
  {
    action: "reactivate",
    label: "Reactivate",
    tone: "success",
    icon: RotateCcw,
    when: (s) => s === "SUSPENDED" || s === "BLOCKED",
  },
  {
    action: "revoke-sessions",
    label: "Sign out all devices",
    tone: "warning",
    icon: LogOut,
    when: (s) => s !== "DELETED",
  },
];

/** Two-factor method, lock and (Super Admin only) reset, with a link to this member's sign-in events. */
function MemberTwoFactor({ member }: { member: AdminUserDetail["member"] }) {
  const { user } = useAuth();
  const { run } = useReauth();
  const reset = useResetMfa("users");
  const [open, setOpen] = useState(false);
  const method =
    (member.mfaMethod as string | null | undefined) ??
    (member.mfaEnabledAt ? "TOTP" : null);
  const lockedUntil =
    typeof member.mfaLockedUntil === "string" &&
    new Date(member.mfaLockedUntil) > new Date()
      ? member.mfaLockedUntil
      : null;
  return (
    <Section title="Two-factor">
      <div className="space-y-3 text-sm">
        <DefinitionList
          className="sm:grid-cols-2"
          items={[
            {
              label: "Method",
              value:
                method === "EMAIL"
                  ? "Email code"
                  : method === "TOTP"
                    ? "Authenticator app"
                    : "Off",
            },
            ...(lockedUntil
              ? [
                  {
                    label: "Locked until",
                    value: formatDateTime(lockedUntil),
                  },
                ]
              : []),
          ]}
        />
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button size="sm" variant="ghost" asChild>
            <Link
              href={`/admin/audit?tab=signins&entityId=${member.id}` as Route}
            >
              Sign-in events
            </Link>
          </Button>
          {user?.role === "Admin" && method && (
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
              Reset two-factor
            </Button>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Reset two-factor for this member?"
        description="Their two-factor is removed and every session ends. If they have a password it is replaced and a reset link is emailed. Your reason is kept in the audit log."
        confirmLabel="Reset two-factor"
        destructive
        reason={{ label: "Reason" }}
        loading={reset.isPending}
        onConfirm={async (reason) => {
          await run(() => reset.mutateAsync({ id: member.id, reason }));
          setOpen(false);
        }}
      />
    </Section>
  );
}

type Tab =
  | "overview"
  | "activity"
  | "timeline"
  | "reports"
  | "ledger"
  | "sessions"
  | "history";

function ListBlock<T>({
  items,
  empty,
  render,
}: {
  items: T[];
  empty: string;
  render: (item: T) => ReactNode;
}) {
  if (items.length === 0)
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y divide-border text-sm">{items.map(render)}</ul>
  );
}

function BasicDetails({ talent }: { talent: Record<string, unknown> }) {
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const text = (key: string) =>
    typeof talent[key] === "string" && talent[key] ? String(talent[key]) : "—";
  // Codes arrive either as strings or as join rows ({ code } / { categoryCode }).
  const codes = (key: string, field: string) =>
    (Array.isArray(talent[key]) ? (talent[key] as unknown[]) : [])
      .map((v) =>
        typeof v === "string"
          ? v
          : String((v as Record<string, unknown>)[field] ?? ""),
      )
      .filter(Boolean);
  return (
    <Section title="Basic details">
      <DefinitionList
        className="sm:grid-cols-2"
        items={[
          { label: "Display name", value: text("displayName") },
          { label: "Stage name", value: text("stageName") },
          { label: "Birth date", value: formatDate(text("dob")) },
          {
            label: "City",
            value:
              typeof talent.cityId === "number"
                ? look.city(talent.cityId) || "—"
                : "—",
          },
          {
            label: "Languages",
            value:
              codes("languages", "languageCode")
                .map(look.language)
                .join(", ") || "—",
          },
          {
            label: "Roles",
            value:
              codes("categories", "categoryCode")
                .map(look.category)
                .join(", ") || "—",
          },
        ]}
      />
    </Section>
  );
}

/** Creator and casting details, rate card and media counts (AD-24). */
function ProfileDetails({ data }: { data: AdminUserDetail }) {
  const look = catalogLookups(useCatalog().data);
  const t = data.talentDetail;
  const c = data.companyDetail;
  if (c)
    return (
      <Section title="Company profile">
        <DefinitionList
          className="sm:grid-cols-2"
          items={[
            {
              label: "Category",
              value: c.categoryCode ? look.category(c.categoryCode) : "—",
            },
            { label: "City", value: look.city(c.cityId) },
            { label: "Plan", value: c.planLabel ?? "Pay as you go" },
            { label: "Listings", value: c.listingsCount },
          ]}
        />
      </Section>
    );
  if (!t) return null;
  const label = (kind: string) =>
    RATE_CARD_FORM.find((row) => row.kind === kind)?.label ?? humanize(kind);
  return (
    <Section title="Profile">
      <div className="space-y-4 text-sm">
        {t.social.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              Social accounts
            </p>
            <ul className="space-y-1">
              {t.social.map((s) => (
                <li
                  key={s.platform}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="min-w-0 truncate">
                    {humanize(s.platform)}
                    {s.handle ? ` @${s.handle}` : ""} ·{" "}
                    {s.followers.toLocaleString("en-IN")}
                    {s.engagementRate !== null && ` · ${s.engagementRate}%`}
                  </span>
                  <Pill tone={s.badge === "verified" ? "success" : "neutral"}>
                    {s.badge === "verified"
                      ? "Verified stats"
                      : "Self-reported"}
                  </Pill>
                </li>
              ))}
            </ul>
          </div>
        )}
        {t.creator && (
          <DefinitionList
            className="sm:grid-cols-2"
            items={[
              {
                label: "Niches",
                value: t.creator.nicheCodes.map(look.niche).join(", ") || "—",
              },
              {
                label: "Rate card",
                value: t.creator.rateCard.length
                  ? t.creator.rateCard
                      .map(
                        (r) =>
                          `${label(r.deliverable)} ${formatPaise(r.pricePaise)}${r.note ? ` (${r.note})` : ""}`,
                      )
                      .join(" · ")
                  : "—",
              },
              {
                label: "Sample reels",
                value:
                  t.creator.sampleReelUrls.length + t.media.sampleReels.length,
              },
            ]}
          />
        )}
        {t.casting && (
          <DefinitionList
            className="sm:grid-cols-2"
            items={[
              {
                label: "Height",
                value: t.casting.heightCm ? `${t.casting.heightCm} cm` : "—",
              },
              {
                label: "Body type",
                value: t.casting.bodyType
                  ? look.bodyType(t.casting.bodyType)
                  : "—",
              },
              {
                label: "Screen age",
                value:
                  t.casting.screenAgeMin !== null
                    ? `${t.casting.screenAgeMin}–${t.casting.screenAgeMax ?? ""}`
                    : "—",
              },
              {
                label: "Skills",
                value: t.casting.skills.join(", ") || "—",
              },
              {
                label: "Day rate",
                value:
                  t.casting.dayRatePaise !== null
                    ? formatPaise(t.casting.dayRatePaise)
                    : "—",
              },
            ]}
          />
        )}
        <DefinitionList
          className="sm:grid-cols-2"
          items={[
            {
              label: "Portfolio media",
              value: `${t.media.castingPhotos.length} photos · ${t.media.showreel.length} showreel · ${t.media.portfolio.length} portfolio`,
            },
            { label: "Portfolio links", value: t.links.length },
            { label: "Profile strength", value: `${t.completeness}%` },
          ]}
        />
      </div>
    </Section>
  );
}

function Detail({ data, id }: { data: AdminUserDetail; id: string }) {
  const fieldId = useId();
  const { can } = useAdminPermissions();
  const act = useUserAction(id);
  const [pending, setPending] = useState<(typeof ACTIONS)[number] | null>(null);
  const [days, setDays] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [chat, setChat] = useState(false);
  const m = data.member;
  const name =
    [m.firstName, m.lastName].filter(Boolean).join(" ") ||
    m.companyProfile?.companyName ||
    m.username;
  const staffTarget = m.role !== "member";

  const moderationActions =
    can("users.moderate") && !staffTarget
      ? ACTIONS.filter((a) => a.when(m.status)).map((a) => {
          const Icon = a.icon;
          return (
            <Button
              key={a.action}
              size="sm"
              variant={
                a.destructive
                  ? "destructive"
                  : a.tone === "success"
                    ? "success"
                    : "outline"
              }
              onClick={() => setPending(a)}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {a.label}
            </Button>
          );
        })
      : null;

  return (
    <div className="space-y-4">
      {moderationActions && (
        <PageHeaderActions>{moderationActions}</PageHeaderActions>
      )}
      <header className="rounded-2xl border border-border bg-linear-to-r from-brand/5 via-card to-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <NameAvatar name={name} size="2xl" />
          <div className="min-w-0 flex-1 basis-48">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-words font-display text-2xl font-bold tracking-tight">
                {name}
              </h1>
              <StatusBadge status={m.status} />
              <Pill>{staffTarget ? m.role : humanize(m.accountType)}</Pill>
            </div>
            <p className="mt-1 break-words text-sm text-muted-foreground">
              @{m.username} · Joined {formatDateTime(m.createdAt)}
            </p>
          </div>
          {!staffTarget &&
            can("support.manage") &&
            ["ACTIVE", "SUSPENDED"].includes(m.status) && (
              <Button onClick={() => setChat(true)}>
                <MessageSquare className="size-4" aria-hidden />
                Message
              </Button>
            )}
        </div>
        {moderationActions && (
          <div className="mt-4 flex flex-wrap gap-2 lg:hidden">
            {moderationActions}
          </div>
        )}
      </header>
      {chat && (
        <MemberChatDrawer
          member={{ id, name }}
          onClose={() => setChat(false)}
        />
      )}
      <div className="grid grid-cols-2 divide-x divide-border overflow-hidden rounded-2xl border border-border bg-card sm:grid-cols-4">
        {[
          {
            label: "Applications",
            count: data.applications.length,
            to: "activity",
          },
          { label: "Listings", count: data.listings.length, to: "activity" },
          {
            label: "Reports",
            count: data.reportsAgainst.length,
            to: "reports",
          },
          {
            label: "Active sessions",
            count: data.sessions.length,
            to: "sessions",
          },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            className="flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-hover"
            onClick={() => setTab(item.to as Tab)}
          >
            <span className="text-xs font-medium text-muted-foreground">
              {item.label}
            </span>
            <span className="font-display text-xl font-semibold tabular-nums">
              {item.count}
            </span>
          </button>
        ))}
      </div>
      {m.statusReason && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950 sm:items-center sm:px-4 sm:text-sm dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-100"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0 dark:text-amber-400"
            aria-hidden
          />
          <p className="min-w-0 flex-1 break-words leading-relaxed">
            <span className="font-semibold">Status reason:</span>{" "}
            {m.statusReason}
          </p>
        </div>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
          <Section title="Account">
            <DefinitionList
              className="sm:grid-cols-2 xl:grid-cols-1"
              items={[
                { label: "Username", value: m.username },
                { label: "Email", value: m.email ?? "—" },
                { label: "Phone", value: m.phoneE164 ?? "—" },
                {
                  label: "Member id",
                  value: <span className="font-mono text-xs">{m.id}</span>,
                },
                ...(m.companyMembership?.role === "MEMBER"
                  ? [
                      {
                        label: "Company workspace",
                        value: m.companyMembership.company.companyName,
                      },
                      {
                        label: "Workspace access",
                        value: m.companyMembership.status
                          .toLowerCase()
                          .replaceAll("_", " "),
                      },
                    ]
                  : []),
                ...(m.companyProfile
                  ? [
                      { label: "Company", value: m.companyProfile.companyName },
                      {
                        label: "Verification",
                        value: (
                          <StatusBadge
                            status={m.companyProfile.verificationStatus}
                          />
                        ),
                      },
                      {
                        label: "Credit balance",
                        value: m.companyProfile.wallet?.balance ?? "—",
                      },
                    ]
                  : []),
                ...(m.talentProfile
                  ? [
                      {
                        label: "Talent profile id",
                        value: (
                          <span className="font-mono text-xs">
                            {m.talentProfile.id}
                          </span>
                        ),
                      },
                      {
                        label: "KYC",
                        value: (
                          <StatusBadge
                            status={String(
                              m.talentProfile.kycStatus ?? "NOT_SUBMITTED",
                            )}
                          />
                        ),
                      },
                      {
                        label: "Minor",
                        value: m.talentProfile.isMinor ? "Yes" : "No",
                      },
                      {
                        label: "Visibility",
                        value: humanize(
                          String(m.talentProfile.visibility ?? ""),
                        ),
                      },
                    ]
                  : []),
              ]}
            />
            {m.companyProfile && can("payments.manage") && (
              <div className="mt-3 flex justify-end">
                <Button size="sm" variant="outline" asChild>
                  <Link
                    href={
                      `/admin/payments?companyId=${m.companyProfile.id}` as Route
                    }
                  >
                    Credits & orders
                  </Link>
                </Button>
              </div>
            )}
          </Section>

          <MemberTwoFactor member={m} />
        </aside>

        <div className="min-w-0 space-y-4">
          <TabBar
            label="Member records"
            value={tab}
            onChange={setTab}
            items={[
              {
                value: "overview",
                label: "Overview",
                icon: <User className="size-4" aria-hidden />,
              },
              {
                value: "activity",
                label: "Listings & applications",
                icon: <FolderKanban className="h-4 w-4" aria-hidden />,
              },
              {
                value: "timeline",
                label: "Activity",
                icon: <Clock className="h-4 w-4" aria-hidden />,
              },
              {
                value: "reports",
                label: "Reports",
                count: data.reportsAgainst.length,
                icon: <Flag className="h-4 w-4" aria-hidden />,
              },
              {
                value: "ledger",
                label: "Credits",
                icon: <Coins className="h-4 w-4" aria-hidden />,
              },
              {
                value: "sessions",
                label: "Sessions",
                count: data.sessions.length,
                icon: <MonitorSmartphone className="h-4 w-4" aria-hidden />,
              },
              {
                value: "history",
                label: "Moderation",
                icon: <Shield className="h-4 w-4" aria-hidden />,
              },
            ]}
          />

          {tab === "overview" && (
            <div className="grid items-start gap-4 2xl:grid-cols-2 [overflow-wrap:anywhere]">
              {m.talentProfile && <BasicDetails talent={m.talentProfile} />}
              <ProfileDetails data={data} />
              {!m.talentProfile && !m.companyProfile && (
                <Section title="Profile">
                  <p className="text-sm text-muted-foreground">
                    No profile details yet.
                  </p>
                </Section>
              )}
            </div>
          )}
          {tab === "activity" && (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Section title="Listings">
                <ListBlock
                  items={data.listings}
                  empty="No listings"
                  render={(l) => (
                    <li key={l.id} className="flex items-center gap-2 py-2">
                      <Link
                        className="flex-1 truncate hover:underline"
                        href={`/admin/listings/${l.id}` as Route}
                      >
                        {l.title || "Untitled"}
                      </Link>
                      <StatusBadge status={l.status} />
                    </li>
                  )}
                />
              </Section>
              <Section title="Applications">
                <ListBlock
                  items={data.applications}
                  empty="No applications"
                  render={(a) => (
                    <li key={a.id} className="flex items-center gap-2 py-2">
                      <Link
                        className="flex-1 truncate hover:underline"
                        href={`/admin/listings/${a.listingId}` as Route}
                      >
                        Listing {a.listingId.slice(0, 8)}
                      </Link>
                      <span className="text-xs text-muted-foreground">
                        {formatRelative(a.createdAt)}
                      </span>
                      <StatusBadge status={a.status} />
                    </li>
                  )}
                />
              </Section>
              <Section
                title="Conversations"
                className="md:col-span-2 xl:col-span-1"
              >
                <ListBlock
                  items={data.threads}
                  empty="No conversations"
                  render={(t) => (
                    <li key={t.id} className="flex items-center gap-2 py-2">
                      <span className="flex-1 truncate font-mono text-xs">
                        {t.id}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {formatRelative(t.lastMessageAt)}
                      </span>
                      <StatusBadge status={t.status} />
                    </li>
                  )}
                />
              </Section>
            </div>
          )}

          {tab === "timeline" && <MemberActivityLog memberId={id} />}

          {tab === "reports" && (
            <Section
              title={`Reports against this member · ${data.reportsFiled} filed by them`}
            >
              <ListBlock
                items={data.reportsAgainst}
                empty="No reports"
                render={(r) => (
                  <li key={r.id} className="flex items-center gap-2 py-2">
                    <Link
                      className="flex-1 hover:underline"
                      href={`/admin/reports/${r.id}` as Route}
                    >
                      {humanize(r.reason)}
                    </Link>
                    <span className="text-xs text-muted-foreground">
                      {formatRelative(r.createdAt)}
                    </span>
                    <StatusBadge status={r.status} />
                  </li>
                )}
              />
            </Section>
          )}

          {tab === "ledger" && (
            <Section title="Recent credit movements">
              <ListBlock
                items={data.ledger}
                empty="No credit movements"
                render={(row) => (
                  <li key={row.id} className="flex items-center gap-2 py-2">
                    <span className="flex-1">{humanize(row.reason)}</span>
                    <span className="tabular-nums">
                      {row.delta > 0 ? `+${row.delta}` : row.delta}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(row.createdAt)}
                    </span>
                  </li>
                )}
              />
            </Section>
          )}

          {tab === "sessions" && (
            <Section title="Active sessions">
              <ListBlock
                items={data.sessions}
                empty="No active sessions"
                render={(s) => (
                  <li
                    key={s.family}
                    className="flex flex-wrap items-center gap-2 py-2"
                  >
                    <span className="flex-1">
                      {humanize(s.clientKind)}{" "}
                      {s.appVersion ? `v${s.appVersion}` : ""}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {s.ipAddress ?? "—"} · last used{" "}
                      {formatRelative(s.lastUsedAt ?? s.createdAt)}
                    </span>
                  </li>
                )}
              />
            </Section>
          )}

          {tab === "history" && (
            <Section title="Moderation history">
              <ListBlock
                items={data.moderationHistory}
                empty="No moderation actions"
                render={(h) => (
                  <li key={h.id} className="py-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{humanize(h.action)}</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDateTime(h.createdAt)}
                      </span>
                    </div>
                    {h.reason && (
                      <p className="text-xs text-muted-foreground">
                        {h.reason}
                      </p>
                    )}
                  </li>
                )}
              />
            </Section>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title={`${pending?.label} ${name}?`}
        description={
          pending?.action === "suspend"
            ? "Suspended members can sign in but cannot post, apply, message or buy."
            : pending?.action === "block"
              ? "Blocked members cannot sign in; their profile is hidden and sessions end."
              : pending?.action === "revoke-sessions"
                ? "All devices are signed out immediately, including open chats."
                : pending?.action === "reactivate"
                  ? "This restores full account access and notifies the member."
                  : "The member is notified."
        }
        tone={pending?.tone}
        confirmVariant={
          pending?.destructive
            ? "destructive"
            : pending?.tone === "success"
              ? "success"
              : "default"
        }
        confirmIcon={
          pending?.tone === "success" ? (
            <Check className="h-4 w-4" aria-hidden />
          ) : undefined
        }
        confirmLabel={pending?.label}
        destructive={pending?.destructive}
        reason={{ label: "Reason" }}
        loading={act.isPending}
        onConfirm={async (reason) => {
          if (!pending) return;
          await act.mutateAsync({
            action: pending.action,
            reason,
            days: days ? Number(days) : undefined,
          });
          setPending(null);
          setDays("");
        }}
      >
        {pending?.action === "suspend" && (
          <div className="max-w-48 space-y-1.5">
            <Label htmlFor={`${fieldId}-days`}>
              Days (empty = until lifted)
            </Label>
            <Input
              id={`${fieldId}-days`}
              type="number"
              min={1}
              max={365}
              value={days}
              onChange={(e) => setDays(e.target.value)}
            />
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}

export default function AdminUserPage() {
  const { id } = useParams<{ id: string }>();
  const user = useAdminUser(id);
  return (
    <RequirePermission permission="users.read">
      <QueryState query={user} skeleton={<AdminUserDetailSkeleton />}>
        {(data) => <Detail data={data} id={id} />}
      </QueryState>
    </RequirePermission>
  );
}
