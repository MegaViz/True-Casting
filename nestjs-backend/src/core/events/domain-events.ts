/**
 * Domain event types written to the outbox and the jobs each one triggers.
 * Notifications are not listed here: every event may carry `notify` intents,
 * which the relay turns into one `notify.dispatch` job per recipient.
 */
import type { JobName } from "../queue/queues";

export const DOMAIN_EVENTS = [
  "member.status_changed",
  "member.warned",
  "member.role_changed",
  "media.uploaded",
  "company.verification_submitted",
  "company.verification_decided",
  "kyc.submitted",
  "kyc.decided",
  "guardian.submitted",
  "guardian.decided",
  "listing.submitted",
  "listing.decided",
  "listing.published",
  "listing.removed",
  "listing.closed",
  "listing.featured",
  "listing.decline_remaining",
  "application.created",
  "application.status_changed",
  "application.kyc_required",
  "negotiation.requested",
  "negotiation.decided",
  "audition.viewed",
  "invitation.sent",
  "invitation.answered",
  "chat.unlocked",
  "chat.message_created",
  "chat.refunded",
  "agreed_terms.proposed",
  "agreed_terms.confirmed",
  "credits.changed",
  "order.paid",
  "order.failed",
  "order.refunded",
  "invoice.requested",
  "invoice.ready",
  "support.opened",
  "support.message",
  "report.created",
  "report.resolved",
  "account.deletion_requested",
  "account.export_requested",
  "account.export_ready",
  "staff.invited",
  "company.team_invited",
  "company.team_joined",
] as const;

export type DomainEventType = (typeof DOMAIN_EVENTS)[number];

/** A member to notify about an event (rendered per locale at read time). */
export interface NotificationIntent {
  memberId: string;
  type: string;
  params?: Record<string, string | number | boolean | null>;
  deepLink?: string;
}

export interface JobRoute {
  job: JobName;
  /** Payload field holding an ISO timestamp the job should wait for. */
  delayUntilField?: string;
}

export const EVENT_JOBS: Partial<Record<DomainEventType, JobRoute[]>> = {
  "company.team_invited": [{ job: "email.send" }],
  "media.uploaded": [{ job: "media.process" }],
  "listing.published": [{ job: "match.fanout" }, { job: "promotion.apply" }],
  "listing.decline_remaining": [{ job: "applications.decline-remaining" }],
  "application.status_changed": [{ job: "chat.reveal" }],
  "chat.unlocked": [{ job: "refund.check", delayUntilField: "refundDueAt" }],
  "chat.message_created": [{ job: "chat.moderation" }],
  "invoice.requested": [{ job: "invoice.generate" }],
  "account.export_requested": [{ job: "export.build" }],
};
