# 0009 Email template system

Status: Accepted (29 Nov 2026)

## Context
Almost every email went through one generic `NoticeEmail` with copy rendered by the producer, the
plain-text part was hand-built, the layout hot-linked third-party icons, `lang` was fixed to `en`,
there was no Welcome email and no unsubscribe.

## Decision
- Keep React Email (no new runtime dependency). Shared components in
  `nestjs-backend/src/shared/emails/components/` (`BaseLayout` with locale `lang`/`dir` and dark-mode
  CSS for `prefers-color-scheme` and Outlook.com `[data-ogsc]`, `Button`, `Footer`, `Content`:
  `Heading`, `Paragraph`, `Cta`, `CodeBlock`, `DetailList`, `Notice`) and purpose-built templates:
  `otp`, `password_reset`, `verify_email`, `security_alert`, `invitation`, `invoice`,
  `account_status`, `notification`, `staff_alert`, `contact_form`, `welcome`.
- **Registry** (`shared/emails/index.tsx`): `renderEmail(template, props, { locale })` returns the
  localised subject, HTML and the plain-text part rendered from the same tree. Staff-only templates
  render in English.
- **Jobs** carry `{ template, to, locale, props, secretsEnc?, notAfter?, unsubscribe?, replyTo? }`
  (`shared/emails/job.ts`, `templateEmail()`); codes and token links stay encrypted in the job.
  The worker also accepts the old job shape for one release (jobs queued before a deploy).
- Verify email moved from the HTTP request to the `auth` queue.
- **Welcome** (Q-E1): sent once on staff approval — `kyc.approved` (talent) and `company.verified`
  (company), replacing that type's generic email; members without an email get nothing extra.
- **Unsubscribe** (Q-E5): non-mandatory notification emails carry a footer link to
  `/auth/unsubscribe?token=…` (confirmation page) and `List-Unsubscribe` +
  `List-Unsubscribe-Post: List-Unsubscribe=One-Click` pointing at
  `POST /api/v1/email/unsubscribe?token=…` on the API origin. Tokens are HMAC-signed
  (memberId + category) and switch one EMAIL category off. Account status and security mail is
  mandatory and carries no unsubscribe.
- Contact-form mail sets `Reply-To` to the sender (Q-E7). Socials removed from the footer (Q-E4).
  Security alerts show the time (and device type where known), never IP or location (Q-E3).
- Copy lives in `core/i18n/{en,hi,te}.json` under `emails.*`; member-facing templates ship in
  Telugu and Hindi (Q-E2).
- Metrics: `email_sent_total{template,result}`, `email_render_seconds{template}`.

## Consequences
- `npm run emails:render` writes every template × locale to `email-previews/` (git-ignored) for
  browser review; `src/shared/emails/emails.test.ts` checks every template × locale (secrets present,
  under 100 KB, no third-party hosts).
- Real-client checks (Outlook desktop, Outlook.com, Gmail web/apps, Apple Mail; light and dark) and
  SPF/DKIM/DMARC verification in Resend are manual release steps (Q-E6, Q-E10).
