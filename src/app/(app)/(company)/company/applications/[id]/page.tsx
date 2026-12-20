"use client";

/**
 * Application detail (company view): profile snapshot + live profile, quote
 * and pitch, audition (first view marks it VIEWED), negotiations, timeline
 * and the decisions: shortlist, decline, select (KYC gate), complete,
 * message (unlock), report and block.
 */
import type { Route } from "next";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import {
  TalentHeader,
  TalentProfileView,
} from "@/app/(app)/(company)/company/components/talent-profile-view";
import { UnlockChatDialog } from "@/components/common/chat/unlock-chat-dialog";
import {
  DefinitionList,
  PageHeaderActions,
  PageTitle,
  Section,
} from "@/components/common/page-parts";
import { ReportDialog } from "@/components/common/report-dialog";
import {
  ApplicationDetailSkeleton,
  CompactListSkeleton,
} from "@/components/common/skeletons";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  BookmarkPlus,
  Check,
  CheckCircle2,
  MessageSquare,
  MoreHorizontal,
  Play,
  X,
} from "@/components/ui/icons";
import { MediaPreview } from "@/components/ui/media-viewer";
import { QueryState } from "@/components/ui/query-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { errorMessage, hasCode } from "@/lib/api/errors";
import type { ApplicationDetail } from "@/lib/api/types";
import {
  formatCount,
  formatDateTime,
  formatPaise,
  humanize,
} from "@/lib/format";
import { showErrorToast } from "@/lib/toast/toast-api";
import {
  useApplication,
  useApplicationDecision,
  useApplicationTimeline,
  useAudition,
  useDeclineApplication,
  useNegotiationDecision,
} from "@/services/applications";
import { catalogLookups, useCatalog } from "@/services/catalog";
import { useListing } from "@/services/listings";
import { useBlockMember } from "@/services/safety";

export default function ApplicationPage() {
  const { id } = useParams<{ id: string }>();
  const application = useApplication(id);
  return (
    <QueryState query={application} skeleton={<ApplicationDetailSkeleton />}>
      {(data) => <ApplicationDetailView application={data} />}
    </QueryState>
  );
}

function ApplicationDetailView({
  application,
}: {
  application: ApplicationDetail;
}) {
  const listing = useListing(application.listingId);
  const timeline = useApplicationTimeline(application.id);
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const shortlist = useApplicationDecision(application.id, "shortlist");
  const select = useApplicationDecision(application.id, "select");
  const complete = useApplicationDecision(application.id, "complete");
  const decline = useDeclineApplication(application.id);
  const negotiation = useNegotiationDecision(application.id);
  const audition = useAudition(application.id);
  const block = useBlockMember();

  const [declining, setDeclining] = useState(false);
  const [kycBlocked, setKycBlocked] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [pendingNeg, setPendingNeg] = useState<{
    id: string;
    decision: "accept" | "decline";
  } | null>(null);

  const snapshot = application.profileSnapshot ?? {};
  const name =
    application.profile?.displayName ?? snapshot.displayName ?? "Talent";
  const role = listing.data?.roles.find((r) => r.id === application.roleId);
  const open =
    application.status === "APPLIED" || application.status === "SHORTLISTED";

  const onSelect = async () => {
    try {
      await select.mutateAsync();
    } catch (error) {
      if (hasCode(error, "KYC_REQUIRED")) setKycBlocked(true);
      else showErrorToast(errorMessage(error));
    }
  };

  const decisionActions = (
    <>
      {application.status === "APPLIED" && (
        <Button
          size="sm"
          variant="outline"
          loading={shortlist.isPending}
          onClick={() => shortlist.mutate()}
        >
          <BookmarkPlus className="h-3.5 w-3.5" aria-hidden />
          Shortlist
        </Button>
      )}
      {open && (
        <Button
          size="sm"
          variant="success"
          loading={select.isPending}
          onClick={onSelect}
        >
          <Check className="h-3.5 w-3.5" aria-hidden />
          Select
        </Button>
      )}
      {open && (
        <Button
          size="sm"
          variant="destructive"
          onClick={() => setDeclining(true)}
        >
          <X className="h-3.5 w-3.5" aria-hidden />
          Decline
        </Button>
      )}
      {application.status === "SELECTED" && !application.completedAt && (
        <Button
          size="sm"
          variant="success"
          loading={complete.isPending}
          onClick={() => complete.mutate()}
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
          Mark completed
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={() => setUnlocking(true)}>
        <MessageSquare className="h-3.5 w-3.5" aria-hidden />
        Message
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="More actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setReporting(true)}>
            Report
          </DropdownMenuItem>
          {application.talentMemberId && (
            <DropdownMenuItem onSelect={() => setBlocking(true)}>
              Block
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );

  return (
    <div className="space-y-4">
      <PageHeaderActions>{decisionActions}</PageHeaderActions>
      <PageTitle
        title={name}
        meta={<StatusBadge status={application.status} />}
        description={
          <>
            Applied to{" "}
            <Link
              className="underline-offset-2 hover:underline"
              href={
                `/company/listings/${application.listingId}/applicants` as Route
              }
            >
              {listing.data?.title ?? "listing"}
            </Link>
            {role ? ` · ${role.title}` : ""} ·{" "}
            {formatDateTime(application.createdAt)}
          </>
        }
        actions={
          <div className="flex flex-wrap gap-2 lg:hidden">
            {decisionActions}
          </div>
        }
      />

      {application.completedAt && (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
          Completed on {formatDateTime(application.completedAt)}.
        </p>
      )}
      {application.status === "DECLINED" && application.declineReason && (
        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
          Declined: {application.declineReason}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          <Section title="Application">
            <DefinitionList
              items={[
                { label: "Quote", value: formatPaise(application.quotePaise) },
                {
                  label: "Agreed amount",
                  value: formatPaise(application.agreedPaise),
                },
                {
                  label: "Shortlisted",
                  value: formatDateTime(application.shortlistedAt),
                },
                {
                  label: "Selected",
                  value: formatDateTime(application.selectedAt),
                },
              ]}
            />
            {application.pitch && (
              <div className="mt-4">
                <p className="text-xs text-muted-foreground">Pitch</p>
                <p className="mt-1 whitespace-pre-line text-sm">
                  {application.pitch}
                </p>
              </div>
            )}
          </Section>

          {application.audition && (
            <Section
              title="Audition video"
              description={
                application.audition.firstViewedAt
                  ? `First viewed ${formatDateTime(application.audition.firstViewedAt)}`
                  : "The talent is told when you first watch it."
              }
            >
              {audition.data?.media ? (
                <MediaPreview
                  media={audition.data.media}
                  className="max-h-[60vh] w-full"
                />
              ) : (
                <Button
                  variant="outline"
                  loading={audition.isPending}
                  onClick={() => audition.mutate()}
                >
                  <Play className="h-4 w-4" /> Watch audition
                </Button>
              )}
            </Section>
          )}

          {application.negotiations.length > 0 && (
            <Section title="Rate negotiation">
              <ul className="space-y-3">
                {application.negotiations.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-md border border-border p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">
                        Asks for {formatPaise(item.requestedPaise)}
                      </span>
                      <StatusBadge status={item.status} />
                      <span className="ml-auto text-xs text-muted-foreground">
                        {formatDateTime(item.createdAt)}
                      </span>
                    </div>
                    {item.reason && (
                      <p className="mt-1 text-muted-foreground">
                        {item.reason}
                      </p>
                    )}
                    {item.status === "PENDING" && (
                      <div className="mt-2 flex gap-2">
                        <Button
                          size="sm"
                          variant="success"
                          loading={
                            pendingNeg?.id === item.id &&
                            pendingNeg.decision === "accept"
                          }
                          disabled={pendingNeg?.id === item.id}
                          onClick={async () => {
                            setPendingNeg({ id: item.id, decision: "accept" });
                            try {
                              await negotiation.mutateAsync({
                                negotiationId: item.id,
                                decision: "accept",
                              });
                            } finally {
                              setPendingNeg(null);
                            }
                          }}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden />
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          loading={
                            pendingNeg?.id === item.id &&
                            pendingNeg.decision === "decline"
                          }
                          disabled={pendingNeg?.id === item.id}
                          onClick={async () => {
                            setPendingNeg({ id: item.id, decision: "decline" });
                            try {
                              await negotiation.mutateAsync({
                                negotiationId: item.id,
                                decision: "decline",
                              });
                            } finally {
                              setPendingNeg(null);
                            }
                          }}
                        >
                          <X className="h-3.5 w-3.5" aria-hidden />
                          Decline
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {application.profile ? (
            <TalentProfileView profile={application.profile} />
          ) : (
            <Section title="Profile at the time of applying">
              <p className="mb-3 text-xs text-muted-foreground">
                The live profile is no longer visible to you.
              </p>
              <DefinitionList
                items={[
                  {
                    label: "Name",
                    value: snapshot.stageName || snapshot.displayName,
                  },
                  { label: "Age", value: snapshot.age ?? "—" },
                  { label: "Gender", value: humanize(snapshot.gender ?? null) },
                  { label: "City", value: look.city(snapshot.cityId) },
                  {
                    label: "Followers",
                    value: formatCount(snapshot.followersTotal ?? null),
                  },
                  {
                    label: "Height",
                    value: snapshot.heightCm ? `${snapshot.heightCm} cm` : "—",
                  },
                ]}
              />
            </Section>
          )}
        </div>

        <div className="space-y-4">
          {application.profile && (
            <Section>
              <TalentHeader profile={application.profile} />
              <Button variant="outline" size="sm" className="mt-3" asChild>
                <Link href={`/company/talent/${application.talentId}` as Route}>
                  Full profile
                </Link>
              </Button>
            </Section>
          )}
          <Section title="Timeline">
            {timeline.isLoading ? (
              <CompactListSkeleton rows={3} />
            ) : timeline.data?.items.length ? (
              <ol className="space-y-3 border-l border-border pl-4">
                {timeline.data.items.map((event) => (
                  <li key={event.id} className="relative text-sm">
                    <span
                      aria-hidden
                      className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand"
                    />
                    <p className="font-medium">{humanize(event.toStatus)}</p>
                    <p className="text-xs text-muted-foreground">
                      {humanize(event.actorKind)} ·{" "}
                      {formatDateTime(event.createdAt)}
                    </p>
                    {event.note && <p className="text-xs">{event.note}</p>}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">No events yet.</p>
            )}
          </Section>
        </div>
      </div>

      <ConfirmDialog
        open={declining}
        onOpenChange={setDeclining}
        title={`Decline ${name}?`}
        description="The talent is notified. A reason is optional and shown to them."
        confirmLabel="Decline"
        destructive
        reason={{
          label: "Reason (optional)",
          minLength: 0,
          hint: "Optional, shown to the talent.",
        }}
        loading={decline.isPending}
        onConfirm={async (reason) => {
          await decline.mutateAsync(reason || undefined);
          setDeclining(false);
        }}
      />

      <Dialog open={kycBlocked} onOpenChange={setKycBlocked}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>KYC needed before selection</DialogTitle>
            <DialogDescription>
              Paid work needs the talent’s identity verified. We have asked{" "}
              {name} to complete KYC in the app; you can select them once it is
              approved. You can still shortlist and message them meanwhile.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <div className="flex justify-end">
              <Button onClick={() => setKycBlocked(false)}>OK</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UnlockChatDialog
        open={unlocking}
        onOpenChange={setUnlocking}
        listingId={application.listingId}
        talentId={application.talentId}
        talentName={name}
      />
      {application.talentMemberId && (
        <>
          <ReportDialog
            open={reporting}
            onOpenChange={setReporting}
            targetType="TALENT"
            targetId={application.talentId}
            subject={name}
          />
          <ConfirmDialog
            open={blocking}
            onOpenChange={setBlocking}
            title={`Block ${name}?`}
            description="They are hidden from you everywhere and any shared conversation is closed."
            confirmLabel="Block"
            destructive
            loading={block.isPending}
            onConfirm={async () => {
              if (application.talentMemberId)
                await block.mutateAsync(application.talentMemberId);
              setBlocking(false);
            }}
          />
        </>
      )}
    </div>
  );
}
