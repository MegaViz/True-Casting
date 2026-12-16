/**
 * Notification type registry (docs/BACKEND_ARCHITECTURE.md §5.4): category
 * (drives preferences), channels beyond in-app + socket, and deep links.
 * Titles/bodies are rendered from core/i18n at read time in the member's
 * locale, so a stored notification never goes stale when copy changes.
 */
import type { NotificationCategory } from "@prisma/client";
import type { NotificationIntent } from "../../core/events/domain-events";

export interface NotificationTypeDef {
  category: NotificationCategory;
  email?: boolean;
  push?: boolean;
  whatsapp?: boolean;
  /** Security/legal notices ignore preferences and the minors rule. */
  mandatory?: boolean;
}

export const NOTIFICATION_TYPES = {
  "application.received": {
    category: "APPLICATION_STATUS",
    push: true,
    email: true,
  },
  "application.shortlisted": {
    category: "APPLICATION_STATUS",
    push: true,
    whatsapp: true,
  },
  "application.selected": {
    category: "APPLICATION_STATUS",
    push: true,
    whatsapp: true,
  },
  "application.declined": { category: "APPLICATION_STATUS", push: true },
  "application.kyc_required": { category: "APPLICATION_STATUS", push: true },
  "application.withdrawn": { category: "APPLICATION_STATUS", push: true },
  "applicants.new_digest": { category: "APPLICATION_STATUS", push: true },
  "negotiation.requested": { category: "APPLICATION_STATUS", push: true },
  "negotiation.accepted": { category: "APPLICATION_STATUS", push: true },
  "negotiation.declined": { category: "APPLICATION_STATUS", push: true },
  "audition.viewed": { category: "APPLICATION_STATUS", push: true },
  "invitation.received": { category: "APPLICATION_STATUS", push: true },
  "invitation.accepted": { category: "APPLICATION_STATUS", push: true },
  "invitation.declined": { category: "APPLICATION_STATUS", push: true },
  "listing.approved": { category: "VERIFICATION", push: true, whatsapp: true },
  "listing.rejected": { category: "VERIFICATION", push: true, whatsapp: true },
  "listing.removed": { category: "VERIFICATION", push: true, whatsapp: true },
  "listing.match": { category: "MATCHES", push: true, whatsapp: true },
  "company.verified": {
    category: "VERIFICATION",
    push: true,
    whatsapp: true,
    email: true,
  },
  "company.rejected": {
    category: "VERIFICATION",
    push: true,
    whatsapp: true,
    email: true,
  },
  "kyc.approved": { category: "VERIFICATION", push: true, whatsapp: true },
  "kyc.rejected": { category: "VERIFICATION", push: true, whatsapp: true },
  "guardian.approved": { category: "VERIFICATION", push: true, whatsapp: true },
  "guardian.rejected": { category: "VERIFICATION", push: true, whatsapp: true },
  "chat.unlocked": { category: "MESSAGES", push: true },
  "chat.message": { category: "MESSAGES", push: true },
  /** End-to-end encrypted chat: the server has no text, so no preview (Q-X6). */
  "chat.message_encrypted": { category: "MESSAGES", push: true },
  "credits.refunded": { category: "BILLING", push: true },
  "credits.granted": { category: "BILLING", push: true },
  "payment.succeeded": { category: "BILLING", push: true },
  "invoice.ready": { category: "BILLING", push: true, email: true },
  "agreed_terms.proposed": { category: "MESSAGES", push: true },
  "agreed_terms.confirmed": { category: "MESSAGES", push: true },
  "account.warned": {
    category: "ACCOUNT",
    push: true,
    email: true,
    mandatory: true,
  },
  "account.suspended": {
    category: "ACCOUNT",
    push: true,
    email: true,
    mandatory: true,
  },
  "account.blocked": { category: "ACCOUNT", email: true, mandatory: true },
  "account.reactivated": {
    category: "ACCOUNT",
    push: true,
    email: true,
    mandatory: true,
  },
  "account.deletion_scheduled": {
    category: "ACCOUNT",
    email: true,
    mandatory: true,
  },
  // No email flag: the export job sends its own email carrying the download link.
  "account.export_ready": { category: "ACCOUNT", mandatory: true },
  "account.adult_handover": {
    category: "ACCOUNT",
    push: true,
    mandatory: true,
  },
  "report.resolved": { category: "ACCOUNT" },
  "company.rep_id_approved": { category: "VERIFICATION", push: true },
  "company.rep_id_rejected": { category: "VERIFICATION", push: true },
  "admin.verification_sla": {
    category: "STAFF_VERIFICATION",
    email: true,
    mandatory: true,
  },
  "admin.company_verification": { category: "STAFF_VERIFICATION", email: true },
  "admin.kyc_submitted": { category: "STAFF_VERIFICATION", email: true },
  "admin.minor_submitted": { category: "STAFF_VERIFICATION", email: true },
  "admin.listing_submitted": { category: "STAFF_LISTING", email: true },
  "admin.report_high_priority": { category: "STAFF_REPORT", email: true },
  "admin.payment_failed": { category: "STAFF_PAYMENT", email: true },
  "admin.large_purchase": { category: "STAFF_PAYMENT", email: true },
  "admin.appeal_received": { category: "STAFF_REPORT", email: true },
  "admin.support_message": { category: "STAFF_REPORT" },
  "support.reply": { category: "ACCOUNT", push: true, email: true },
  "company.member_joined": { category: "ACCOUNT", push: true },
} as const satisfies Record<string, NotificationTypeDef>;

export type NotificationType = keyof typeof NOTIFICATION_TYPES;

export const isNotificationType = (value: string): value is NotificationType =>
  value in NOTIFICATION_TYPES;

/** Categories never sent to minor accounts (DPDP: no profiling or marketing of children). */
export const MINOR_BLOCKED_CATEGORIES: readonly NotificationCategory[] = [
  "MATCHES",
  "MARKETING",
];

/** Typed constructor for outbox notification intents. */
export function notify(
  memberId: string,
  type: NotificationType,
  params: NotificationIntent["params"] = {},
  deepLink?: string,
): NotificationIntent {
  return { memberId, type, params, ...(deepLink ? { deepLink } : {}) };
}

export const DEEP_LINKS = {
  application: (id: string) => `truecasting://applications/${id}`,
  listing: (id: string) => `truecasting://listings/${id}`,
  thread: (id: string) => `truecasting://chat/${id}`,
  invitations: () => "truecasting://invitations",
  wallet: () => "truecasting://credits",
  invoice: (id: string) => `truecasting://billing/invoices/${id}`,
  profile: () => "truecasting://profile",
  verification: () => "truecasting://company/verification",
  support: (id: string) => `truecasting://support/${id}`,
  companyTeam: () => "truecasting://company/team",
  admin: (section: string, id?: string) =>
    `truecasting://admin/${section}${id ? `/${id}` : ""}`,
  adminQueue: (kind: string) => `truecasting://admin/verifications/${kind}`,
};
