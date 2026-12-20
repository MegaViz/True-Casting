"use client";

/** Support conversation with a member panel: assign, resolve, reopen, and reactivate for appeals. */
import type { Route } from "next";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import {
  RequirePermission,
  useAdminPermissions,
} from "@/app/(app)/(admin)/admin/components/admin-context";
import {
  DefinitionList,
  PageHeaderActions,
  PageTitle,
  Section,
} from "@/components/common/page-parts";
import { SupportConversation } from "@/components/common/support/support-conversation";
import { SUPPORT_STATUS } from "@/components/common/support/support-views";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ArrowLeft } from "@/components/ui/icons";
import { QueryState } from "@/components/ui/query-state";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/lib/auth-context";
import { formatDate, humanize, maskPhone } from "@/lib/format";
import { useUserAction } from "@/services/admin";
import {
  useMarkSupportRead,
  useSendSupportMessage,
  useStaffSupportThread,
  useSupportAction,
} from "@/services/support";

function Conversation({ id }: { id: string }) {
  const { user } = useAuth();
  const { can } = useAdminPermissions();
  const thread = useStaffSupportThread(id);
  const send = useSendSupportMessage(id, true);
  const act = useSupportAction(id);
  const { mutate } = useMarkSupportRead(id, true);
  const onSeen = useCallback(() => mutate(), [mutate]);
  const view = thread.view;
  const reactivate = useUserAction(view?.member.id ?? "");
  const [restoring, setRestoring] = useState(false);

  return (
    <QueryState query={thread}>
      {() => {
        if (!view) return null;
        const t = view.thread;
        const m = view.member;
        const actions = (
          <>
            <Button size="sm" variant="ghost" asChild>
              <Link href={"/admin/support" as Route}>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Inbox
              </Link>
            </Button>
            {t.assignedTo !== user?.id && t.status !== "RESOLVED" && (
              <Button
                size="sm"
                variant="outline"
                disabled={act.isPending}
                onClick={() => act.mutate("assign")}
              >
                Take conversation
              </Button>
            )}
            {t.status === "RESOLVED" ? (
              <Button
                size="sm"
                variant="outline"
                disabled={act.isPending}
                onClick={() => act.mutate("reopen")}
              >
                Reopen
              </Button>
            ) : (
              <Button
                size="sm"
                disabled={act.isPending}
                onClick={() => act.mutate("resolve")}
              >
                Mark resolved
              </Button>
            )}
          </>
        );
        return (
          <div className="space-y-4">
            <PageHeaderActions>{actions}</PageHeaderActions>
            <PageTitle
              title={t.subject}
              meta={
                <span className="flex gap-1.5">
                  <Pill tone={SUPPORT_STATUS[t.status].tone}>
                    {t.status === "WAITING_USER"
                      ? "Waiting for member"
                      : t.status === "OPEN"
                        ? "Open"
                        : "Resolved"}
                  </Pill>
                  {t.priority && <Pill tone="warning">Priority</Pill>}
                  {t.category === "APPEAL" && <Pill tone="danger">Appeal</Pill>}
                </span>
              }
              actions={
                <div className="flex flex-wrap justify-end gap-2 lg:hidden">
                  {actions}
                </div>
              }
            />
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <SupportConversation
                mine="staff"
                messages={thread.messages}
                hasOlder={Boolean(thread.hasNextPage)}
                loadingOlder={thread.isFetchingNextPage}
                onLoadOlder={() => thread.fetchNextPage()}
                onSend={(input) => send.mutateAsync(input)}
                onSeen={onSeen}
                placeholder="Reply to the member…"
              />
              <Section title="Member">
                <DefinitionList
                  className="sm:grid-cols-1"
                  items={[
                    {
                      label: "Name",
                      value: (
                        <Link
                          className="underline"
                          href={`/admin/users/${m.id}` as Route}
                        >
                          {m.name}
                        </Link>
                      ),
                    },
                    { label: "Account", value: humanize(m.accountType) },
                    {
                      label: "Status",
                      value: <StatusBadge status={m.status} />,
                    },
                    ...(m.statusReason
                      ? [{ label: "Status reason", value: m.statusReason }]
                      : []),
                    ...(m.suspendedUntil
                      ? [
                          {
                            label: "Suspended until",
                            value: formatDate(m.suspendedUntil),
                          },
                        ]
                      : []),
                    { label: "Email", value: m.email ?? "—" },
                    { label: "Phone", value: maskPhone(m.phone) },
                    { label: "Joined", value: formatDate(m.createdAt) },
                  ]}
                />
                {t.category === "APPEAL" &&
                  m.status === "SUSPENDED" &&
                  can("users.moderate") && (
                    <div className="mt-3 flex justify-end">
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() => setRestoring(true)}
                      >
                        Reactivate account
                      </Button>
                    </div>
                  )}
              </Section>
            </div>
            <ConfirmDialog
              open={restoring}
              onOpenChange={setRestoring}
              title={`Reactivate ${m.name}?`}
              description="The suspension ends now and the member can use their account again."
              confirmLabel="Reactivate"
              confirmVariant="success"
              reason={{ label: "Reason (kept in the audit log)", minLength: 3 }}
              loading={reactivate.isPending}
              onConfirm={async (reason) => {
                await reactivate.mutateAsync({
                  action: "reactivate",
                  reason: reason ?? "",
                });
                setRestoring(false);
                thread.refetch();
              }}
            />
          </div>
        );
      }}
    </QueryState>
  );
}

export default function SupportConversationPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequirePermission permission="support.manage">
      <Conversation id={id} />
    </RequirePermission>
  );
}
