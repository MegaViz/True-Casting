/**
 * mailto: link builders for contact/support flows, driven by SUPPORT_CATEGORIES
 * (the smart support menu).
 */

/**
 * Constructs a mailto: URL with prefilled boilerplate content for contact emails.
 * Works across desktop and mobile browsers.
 *
 * @param options - Configuration for the mailto link
 * @returns Properly encoded mailto: URL string
 */
import { project } from "@/config/project";

function buildContactMailto({
  recipient,
  subject,
  bodyTemplate,
}: {
  recipient: string;
  subject?: string;
  bodyTemplate?: string;
}): string {
  const parts: string[] = [];

  if (subject) {
    parts.push(`subject=${encodeURIComponent(subject)}`);
  }

  if (bodyTemplate) {
    parts.push(`body=${encodeURIComponent(bodyTemplate)}`);
  }

  const queryString = parts.join("&");
  return `mailto:${recipient}${queryString ? `?${queryString}` : ""}`;
}

/**
 * Contact email addresses for different departments.
 */
const CONTACT_EMAILS = {
  general: `hello@${project.domain}`,
  sales: `sales@${project.domain}`,
  support: project.supportEmail,
  security: `security@${project.domain}`,
  partnership: `partners@${project.domain}`,
} as const;

/* ------------------------------------------------------------------ *
 *  Smart Support Menu categorized support templates
 * ------------------------------------------------------------------ */

export type SupportCategoryIconId =
  | "wrench"
  | "shopping-cart"
  | "clipboard-list"
  | "briefcase"
  | "bug"
  | "lightbulb"
  | "receipt"
  | "lock-keyhole"
  | "megaphone";

/**
 * A single support category surfaced in the smart support menu.
 * Each entry carries the recipient address, a bracketed subject prefix and a
 * clean, placeholder-driven email body the user fills in before sending.
 */
export interface SupportCategory {
  /** Stable identifier used for lookups. */
  id: string;
  /** Icon key rendered next to the label in the menu. */
  icon: SupportCategoryIconId;
  /** Human-readable label, e.g. "Technical Support". */
  label: string;
  /** One-line helper shown under the label. */
  description: string;
  /** Destination email address. */
  recipient: string;
  /** Subject line, e.g. "[Technical Support] - ". The user appends a summary. */
  subject: string;
  /** Pre-built, placeholder-driven body template. */
  body: string;
}

const SUPPORT_SIGNATURE = `

Sent via ${project.name}`;

/**
 * The categorized support options shown in the smart support menu.
 * Order here is the order rendered in the dropdown/modal.
 */
export const SUPPORT_CATEGORIES: readonly SupportCategory[] = [
  {
    id: "technical",
    icon: "wrench",
    label: "Technical Support",
    description: "Something isn't working as expected",
    recipient: CONTACT_EMAILS.support,
    subject: "[Technical Support] - <Brief Issue Description>",
    body: `Hi ${project.name} Support Team,

I'm running into a technical issue and need some help.

Account Details
─────────────────
Name: [Your Full Name]
Email: [Your Email Address]
Organization: [Your Organization Name]

What's Happening
─────────────────
[Describe the issue you're experiencing]

Steps to Reproduce
─────────────────
1.
2.
3.

Expected Result:
[What you expected to happen]

Actual Result:
[What actually happened]

Environment
─────────────────
Browser / Device: [e.g. Chrome on Windows 11]
Screenshots / Error messages: [Attach if available]

Thank you!${SUPPORT_SIGNATURE}`,
  },
  {
    id: "purchase",
    icon: "shopping-cart",
    label: "Purchase Support",
    description: "Credits, plans and buying help",
    recipient: CONTACT_EMAILS.sales,
    subject: "[Purchase Support] - <Brief Summary>",
    body: `Hi ${project.name} Sales Team,

I'd like some help with a purchase.

My Details
─────────────────
Name: [Your Full Name]
Email: [Your Work Email]
Organization: [Your Company Name]
Team Size: [Number of team members]

I'm Interested In
─────────────────
[ ] Pro Plan
[ ] Max Plan
[ ] Enterprise / Custom Plan

My Question
─────────────────
[Describe what you'd like to know about pricing, plans or the purchase process]

Thank you!${SUPPORT_SIGNATURE}`,
  },
  {
    id: "general",
    icon: "clipboard-list",
    label: "General Inquiries",
    description: `Questions about ${project.name}`,
    recipient: CONTACT_EMAILS.general,
    subject: "[General Inquiry] - <Brief Summary>",
    body: `Hi ${project.name} Team,

I have a general question.

My Details
─────────────────
Name: [Your Full Name]
Email: [Your Email Address]
Organization: [Your Company/Team Name]

My Question
─────────────────
[Please describe your question or request here]

Thank you!${SUPPORT_SIGNATURE}`,
  },
  {
    id: "partnership",
    icon: "briefcase",
    label: "Business / Partnership",
    description: "Agencies, studios and partnerships",
    recipient: CONTACT_EMAILS.partnership,
    subject: "[Partnership] - <Brief Summary>",
    body: `Hi ${project.name} Team,

I'd like to explore a business or partnership opportunity.

My Details
─────────────────
Name: [Your Full Name]
Email: [Your Email Address]
Organization: [Your Company / Organization Name]
Website: [Your website, if any]

Partnership Type
─────────────────
[ ] Technology Integration
[ ] Reseller / Referral
[ ] Co-Marketing
[ ] Enterprise Customer
[ ] Other

Proposal
─────────────────
[Describe your partnership proposal or integration idea]

Thank you!${SUPPORT_SIGNATURE}`,
  },
  {
    id: "bug",
    icon: "bug",
    label: "Bug Report",
    description: "Report something broken",
    recipient: CONTACT_EMAILS.support,
    subject: "[Bug Report] - <Brief Description>",
    body: `Hi ${project.name} Support Team,

I'd like to report a bug.

Reporter Details
─────────────────
Name: [Your Full Name]
Email: [Your Email Address]
Organization: [Your Organization Name]

Summary
─────────────────
[One-line summary of the bug]

Steps to Reproduce
─────────────────
1.
2.
3.

Expected Result:
[What you expected to happen]

Actual Result:
[What actually happened]

How Often It Happens:
[ ] Every time
[ ] Sometimes
[ ] Happened once

Environment
─────────────────
Browser / Device: [e.g. Chrome on Windows 11]
Screenshots / Console errors: [Attach if available]

Thank you!${SUPPORT_SIGNATURE}`,
  },
  {
    id: "feature",
    icon: "lightbulb",
    label: "Feature Request",
    description: "Suggest an improvement",
    recipient: CONTACT_EMAILS.support,
    subject: "[Feature Request] - <Brief Summary>",
    body: `Hi ${project.name} Team,

I have an idea that would make ${project.name} better.

My Details
─────────────────
Name: [Your Full Name]
Email: [Your Email Address]
Organization: [Your Organization Name]

The Idea
─────────────────
[Describe the feature you'd like to see]

The Problem It Solves
─────────────────
[What pain point would this address for you or your team?]

How You'd Use It
─────────────────
[Describe how you imagine using this feature]

Priority For You:
[ ] Nice to have
[ ] Important
[ ] Critical / blocking

Thank you!${SUPPORT_SIGNATURE}`,
  },
  {
    id: "billing",
    icon: "receipt",
    label: "Billing & Refunds",
    description: "Invoices, charges and refunds",
    recipient: CONTACT_EMAILS.support,
    subject: "[Billing & Refunds] - <Brief Summary>",
    body: `Hi ${project.name} Support Team,

I have a billing-related request.

Account Details
─────────────────
Name: [Your Full Name]
Email: [Your Email Address]
Organization: [Your Organization Name]
Organization Slug: [Your org slug, if known]
Current Plan: [Free / Pro / Max]

Request Type
─────────────────
[ ] Question about a charge
[ ] Request a refund
[ ] Update payment method
[ ] Request an invoice / receipt
[ ] Cancel subscription
[ ] Other

Details
─────────────────
[Describe your billing question or request. Include invoice/transaction ID if available]

Thank you!${SUPPORT_SIGNATURE}`,
  },
  {
    id: "account",
    icon: "lock-keyhole",
    label: "Account & Access Issues",
    description: "Sign-in and access problems",
    recipient: CONTACT_EMAILS.support,
    subject: "[Account & Access] - <Brief Summary>",
    body: `Hi ${project.name} Support Team,

I need help with my account or access.

Account Details
─────────────────
Name: [Your Full Name]
Account Email: [The email on your ${project.name} account]
Organization: [Your Organization Name]

Issue Type
─────────────────
[ ] Can't sign in
[ ] Two-factor (2FA) problem
[ ] Password reset not working
[ ] Locked out / account suspended
[ ] Permissions / role issue
[ ] Other

Details
─────────────────
[Describe what's happening and any error messages you see]

Please note: never share your password in this email.

Thank you!${SUPPORT_SIGNATURE}`,
  },
  {
    id: "other",
    icon: "megaphone",
    label: "Other",
    description: "Anything else",
    recipient: CONTACT_EMAILS.general,
    subject: "[Other] - <Brief Summary>",
    body: `Hi ${project.name} Team,

I'd like to get in touch.

My Details
─────────────────
Name: [Your Full Name]
Email: [Your Email Address]
Organization: [Your Company/Team Name]

Message
─────────────────
[Please share what's on your mind]

Thank you!${SUPPORT_SIGNATURE}`,
  },
] as const;

/** Look up a support category by id. */
function getSupportCategory(id: string): SupportCategory | undefined {
  return SUPPORT_CATEGORIES.find((c) => c.id === id);
}

/**
 * Builds a mailto: URL for a given support category.
 *
 * @param category - A SupportCategory or its id.
 * @param recipientOverride - Optional address to send to instead of the category default.
 * @returns Properly encoded mailto: URL string (empty string for unknown ids).
 */
export function buildSupportMailto(
  category: SupportCategory | string,
  recipientOverride?: string,
): string {
  const resolved =
    typeof category === "string" ? getSupportCategory(category) : category;

  if (!resolved) return "";

  return buildContactMailto({
    recipient: recipientOverride ?? resolved.recipient,
    subject: resolved.subject,
    bodyTemplate: resolved.body,
  });
}
