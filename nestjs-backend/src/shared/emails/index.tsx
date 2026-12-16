/**
 * Email template registry: `renderEmail(template, props, { locale })` returns
 * the localised subject, HTML and the plain-text part rendered from the same
 * tree. Producers queue `{ template, to, locale, props }`; the worker renders.
 * Send logic lives in modules/email/email.service.tsx.
 */
import { render } from "@react-email/render";
import type { ReactElement } from "react";
import type { Locale } from "@prisma/client";
import { translate } from "../../core/i18n/i18n.service";
import {
  InvitationEmail,
  type InvitationEmailProps,
} from "./templates/InvitationEmail";
import { InvoiceEmail, type InvoiceEmailProps } from "./templates/InvoiceEmail";
import {
  AccountStatusEmail,
  ContactFormEmail,
  type ContactFormEmailProps,
  type MessageEmailProps,
  NotificationEmail,
  StaffAlertEmail,
} from "./templates/MessageEmails";
import { OtpEmail, type OtpEmailProps } from "./templates/OtpEmail";
import {
  PasswordResetEmail,
  type PasswordResetEmailProps,
} from "./templates/PasswordResetEmail";
import {
  SecurityAlertEmail,
  type SecurityAlertEmailProps,
} from "./templates/SecurityAlertEmail";
import type { T, TemplateProps } from "./templates/types";
import {
  VerifyEmailEmail,
  type VerifyEmailEmailProps,
} from "./templates/VerifyEmailEmail";
import { WelcomeEmail, type WelcomeEmailProps } from "./templates/WelcomeEmail";

export interface EmailTemplateProps {
  otp: OtpEmailProps;
  password_reset: PasswordResetEmailProps;
  verify_email: VerifyEmailEmailProps;
  security_alert: SecurityAlertEmailProps;
  invitation: InvitationEmailProps;
  invoice: InvoiceEmailProps;
  account_status: MessageEmailProps;
  notification: MessageEmailProps;
  staff_alert: MessageEmailProps;
  contact_form: ContactFormEmailProps;
  welcome: WelcomeEmailProps;
}
export type EmailTemplate = keyof EmailTemplateProps;

interface TemplateDef<P> {
  component: (input: TemplateProps<P>) => ReactElement;
  subject: (t: T, props: P) => string;
  /** Staff-only mail is English whatever the recipient's locale (Q-E2). */
  staff?: boolean;
}

const TEMPLATES: { [K in EmailTemplate]: TemplateDef<EmailTemplateProps[K]> } =
  {
    otp: {
      component: OtpEmail,
      subject: (t, p) => t(`emails.${p.purpose}.subject`),
    },
    password_reset: {
      component: PasswordResetEmail,
      subject: (t) => t("emails.password_reset.subject"),
    },
    verify_email: {
      component: VerifyEmailEmail,
      subject: (t) => t("emails.verify_email.subject"),
    },
    security_alert: {
      component: SecurityAlertEmail,
      subject: (t, p) => t(`emails.${p.variant}.subject`),
    },
    invitation: {
      component: InvitationEmail,
      subject: (t, p) =>
        t(`emails.${p.variant}.subject`, {
          role: p.role ?? "",
          companyName: p.companyName || t("emails.team_invite.your_company"),
        }),
      // Staff invites go to new staff, whose locale is unknown: English.
    },
    invoice: {
      component: InvoiceEmail,
      subject: (t, p) =>
        t("emails.invoice.subject", { invoiceNumber: p.invoiceNumber }),
    },
    account_status: {
      component: AccountStatusEmail,
      subject: (_t, p) => p.title,
    },
    notification: { component: NotificationEmail, subject: (_t, p) => p.title },
    staff_alert: {
      component: StaffAlertEmail,
      subject: (_t, p) => p.title,
      staff: true,
    },
    contact_form: {
      component: ContactFormEmail,
      subject: (t, p) => t("emails.contact.subject", { topic: p.topic }),
      staff: true,
    },
    welcome: {
      component: WelcomeEmail,
      subject: (t, p) =>
        t(
          `emails.welcome.${p.audience === "COMPANY" ? "company" : "talent"}.subject`,
        ),
    },
  };

export const EMAIL_TEMPLATES = Object.keys(TEMPLATES) as EmailTemplate[];

export function isEmailTemplate(value: unknown): value is EmailTemplate {
  return typeof value === "string" && value in TEMPLATES;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/** Gmail clips messages over ~102 KB; templates stay well under this. */
export const EMAIL_HTML_BUDGET_BYTES = 100_000;

export async function renderEmail<K extends EmailTemplate>(
  template: K,
  props: EmailTemplateProps[K],
  options: { locale?: Locale; unsubscribeUrl?: string } = {},
): Promise<RenderedEmail> {
  const def = TEMPLATES[template] as TemplateDef<EmailTemplateProps[K]>;
  const locale: Locale = def.staff ? "en" : (options.locale ?? "en");
  const t: T = (key, params) => translate(key, params, locale) ?? key;
  const element = def.component({
    t,
    props,
    locale,
    unsubscribeUrl: options.unsubscribeUrl,
  });
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);
  return { subject: def.subject(t, props), html, text };
}
