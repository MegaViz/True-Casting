"use client";

/**
 * Report detail: the reported content (listing, member, or ±10 messages of
 * decrypted chat context), reporter/target history, assign / start review,
 * and resolve with an action and a note.
 */
import type { Route } from "next";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useId, useState } from "react";
import { RequirePermission } from "@/app/(app)/(admin)/admin/components/admin-context";
import { PriorityPill } from "@/app/(app)/(admin)/admin/reports/components/priority-pill";
import { ListingView } from "@/components/common/listing-view";
import {
  DefinitionList,
  PageHeaderActions,
  PageTitle,
  Section,
} from "@/components/common/page-parts";
import { ReportDetailSkeleton } from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  UserCheck,
} from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryState } from "@/components/ui/query-state";
import { OptionSelect } from "@/components/ui/select";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import type { AdminReportDetail, ReportAction } from "@/lib/api/types";
import { useAuth } from "@/lib/auth-context";
import { formatDateTime, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useAdminReport, useReportAction } from "@/services/admin";

function actionsFor(
  detail: AdminReportDetail,
): { value: ReportAction; label: string }[] {
  const options: { value: ReportAction; label: string }[] = [
    { value: "DISMISS", label: "Dismiss (no action)" },
  ];
  if (detail.report.targetMemberId) {
    options.push(
      { value: "WARN", label: "Warn the member" },
      { value: "SUSPEND", label: "Suspend the member" },
      { value: "BLOCK", label: "Block the member" },
    );
  }
  if (detail.report.targetType === "LISTING")
    options.push({ value: "REMOVE_LISTING", label: "Remove the listing" });
  if (detail.report.targetType === "MESSAGE")
    options.push({ value: "REMOVE_MESSAGE", label: "Remove the message" });
  return options;
}

export default function ReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const fieldId = useId();
  const { user } = useAuth();
  const report = useAdminReport(id);
  const act = useReportAction(id);
  const [resolving, setResolving] = useState(false);
  const [action, setAction] = useState<ReportAction>("DISMISS");
  const [days, setDays] = useState(7);
  const [pendingKind, setPendingKind] = useState<"assign" | "start" | null>(
    null,
  );

  return (
    <RequirePermission permission="reports.resolve">
      <QueryState query={report} skeleton={<ReportDetailSkeleton />}>
        {(detail) => {
          const r = detail.report;
          const open = r.status !== "RESOLVED";
          const headerActions = (
            <>
              <Button size="sm" variant="ghost" asChild>
                <Link href={"/admin/reports" as Route}>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                  Back to queue
                </Link>
              </Button>
              {open && r.assignedTo !== user?.id && (
                <Button
                  size="sm"
                  variant="outline"
                  loading={act.isPending && pendingKind === "assign"}
                  disabled={act.isPending}
                  onClick={async () => {
                    setPendingKind("assign");
                    try {
                      await act.mutateAsync({ kind: "assign" });
                    } finally {
                      setPendingKind(null);
                    }
                  }}
                >
                  <UserCheck className="h-3.5 w-3.5" aria-hidden />
                  Assign to me
                </Button>
              )}
              {r.status === "OPEN" && (
                <Button
                  size="sm"
                  variant="outline"
                  loading={act.isPending && pendingKind === "start"}
                  disabled={act.isPending}
                  onClick={async () => {
                    setPendingKind("start");
                    try {
                      await act.mutateAsync({ kind: "start" });
                    } finally {
                      setPendingKind(null);
                    }
                  }}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden />
                  Start review
                </Button>
              )}
              {open && (
                <Button
                  size="sm"
                  variant="success"
                  onClick={() => setResolving(true)}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                  Resolve
                </Button>
              )}
            </>
          );
          return (
            <div className="space-y-4">
              <PageHeaderActions>{headerActions}</PageHeaderActions>
              <PageTitle
                title={`${humanize(r.reason)} report`}
                meta={
                  <>
                    <PriorityPill priority={r.priority} />
                    <StatusBadge status={r.status} />
                  </>
                }
                description={`${humanize(r.targetType)} · ${humanize(r.source)} · reported ${formatDateTime(r.createdAt)}`}
                actions={
                  <div className="flex flex-wrap justify-end gap-2 lg:hidden">
                    {headerActions}
                  </div>
                }
              />

              <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_22rem]">
                <div className="min-w-0 space-y-4">
                  {detail.context && (
                    <Section
                      title="Conversation context"
                      description="Original text is shown where the platform masked it. This access is audited."
                    >
                      <ol className="space-y-2">
                        {detail.context.messages.map((message) => (
                          <li
                            key={message.id}
                            className={cn(
                              "rounded-md border p-2.5 text-sm",
                              message.anchor
                                ? "border-destructive/60 bg-destructive/5"
                                : "border-border",
                            )}
                          >
                            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <span>
                                {message.senderMemberId === detail.member?.id
                                  ? "Reported member"
                                  : "Other participant"}
                              </span>
                              <span>{formatDateTime(message.createdAt)}</span>
                              {message.anchor && (
                                <Pill tone="danger">Reported</Pill>
                              )}
                              {message.moderation !== "CLEAN" && (
                                <StatusBadge status={message.moderation} />
                              )}
                            </div>
                            <p className="whitespace-pre-wrap break-words">
                              {message.original ?? message.text}
                            </p>
                            {message.original &&
                              message.original !== message.text && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                  Shown to the other side as: {message.text}
                                </p>
                              )}
                          </li>
                        ))}
                      </ol>
                    </Section>
                  )}

                  {detail.listing && <ListingView listing={detail.listing} />}

                  {!detail.context && !detail.listing && (
                    <Section title="Report summary">
                      <p className="text-sm text-muted-foreground">
                        {r.details ??
                          "No additional context attached to this report."}
                      </p>
                    </Section>
                  )}
                </div>

                <aside className="space-y-4 lg:sticky lg:top-14">
                  <Section title="Report">
                    <DefinitionList
                      className="sm:grid-cols-1"
                      items={[
                        {
                          label: "Details from the reporter",
                          value: r.details ?? "—",
                        },
                        {
                          label: "Earlier reports against the target",
                          value: detail.priorReports,
                        },
                        {
                          label: "Assigned to",
                          value: r.assignedTo
                            ? r.assignedTo === user?.id
                              ? "You"
                              : r.assignedTo
                            : "Nobody",
                        },
                        {
                          label: "Resolution",
                          value: r.resolution
                            ? `${humanize(r.resolution)}${r.resolutionNote ? ` — ${r.resolutionNote}` : ""}`
                            : "—",
                        },
                        {
                          label: "Reporter",
                          value: detail.reporter ? (
                            <Link
                              className="underline"
                              href={
                                `/admin/users/${detail.reporter.id}` as Route
                              }
                            >
                              {detail.reporter.name}
                              {detail.reporter.accountType
                                ? ` (${humanize(detail.reporter.accountType)})`
                                : ""}
                            </Link>
                          ) : r.reporterMemberId ? (
                            <Link
                              className="underline"
                              href={
                                `/admin/users/${r.reporterMemberId}` as Route
                              }
                            >
                              Open reporter
                            </Link>
                          ) : r.source === "AUTO_FLAG" ? (
                            "System (auto-flag)"
                          ) : (
                            "—"
                          ),
                        },
                      ]}
                    />
                  </Section>

                  {detail.member && (
                    <Section title="Reported member">
                      <DefinitionList
                        items={[
                          {
                            label: "Name",
                            value:
                              detail.member.name ||
                              detail.member.firstName ||
                              detail.member.username,
                          },
                          {
                            label: "Account",
                            value: humanize(detail.member.accountType),
                          },
                          {
                            label: "Status",
                            value: (
                              <StatusBadge status={detail.member.status} />
                            ),
                          },
                          {
                            label: "Joined",
                            value: formatDateTime(detail.member.createdAt),
                          },
                        ]}
                      />
                      <div className="mt-3 flex justify-end">
                        <Button size="sm" variant="outline" asChild>
                          <Link
                            href={`/admin/users/${detail.member.id}` as Route}
                          >
                            Open member
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                          </Link>
                        </Button>
                      </div>
                    </Section>
                  )}
                </aside>
              </div>

              <ConfirmDialog
                open={resolving}
                onOpenChange={setResolving}
                title="Resolve report"
                description="The action is applied and recorded. The reporter is told the report was handled."
                confirmLabel="Resolve"
                confirmVariant={
                  action === "DISMISS" ? "success" : "destructive"
                }
                confirmIcon={<Check className="h-4 w-4" aria-hidden />}
                destructive={action !== "DISMISS"}
                reason={{ label: "Note (internal)", minLength: 3 }}
                loading={act.isPending}
                onConfirm={async (note) => {
                  await act.mutateAsync({
                    kind: "resolve",
                    action,
                    note,
                    ...(action === "SUSPEND" ? { suspendDays: days } : {}),
                  });
                  setResolving(false);
                  report.refetch();
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor={`${fieldId}-action`}>Action</Label>
                  <OptionSelect
                    id={`${fieldId}-action`}
                    value={action}
                    onValueChange={(value) => setAction(value as ReportAction)}
                    options={actionsFor(detail)}
                  />
                </div>
                {action === "SUSPEND" && (
                  <div className="max-w-40 space-y-1.5">
                    <Label htmlFor={`${fieldId}-days`}>
                      Suspend for (days)
                    </Label>
                    <Input
                      id={`${fieldId}-days`}
                      type="number"
                      min={1}
                      max={365}
                      value={days}
                      onChange={(e) =>
                        setDays(
                          Math.min(
                            365,
                            Math.max(1, Number(e.target.value) || 1),
                          ),
                        )
                      }
                    />
                  </div>
                )}
              </ConfirmDialog>
            </div>
          );
        }}
      </QueryState>
    </RequirePermission>
  );
}
