/**
 * Dev only: renders every email template × locale to `email-previews/`
 * (git-ignored) as .html and .txt for review in a browser. Light and dark
 * mode: open a file and switch the OS / browser colour scheme.
 *   npm run emails:render
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  EMAIL_TEMPLATES,
  type EmailTemplate,
  type EmailTemplateProps,
  renderEmail,
} from "../shared/emails";

const LINK = "https://truecasting.in/auth/reset-password#token=preview";
const FIXTURES: { [K in EmailTemplate]: EmailTemplateProps[K] } = {
  otp: { purpose: "login_code", code: "482913", minutes: 10 },
  password_reset: { link: LINK },
  verify_email: { firstName: "Asha", link: LINK },
  security_alert: { variant: "password_changed", device: "Android app" },
  invitation: {
    variant: "team_invite",
    companyName: "Lumen Films",
    link: LINK,
  },
  invoice: { invoiceNumber: "TC/2026/0042", amount: "₹1,180.00" },
  account_status: {
    title: "Your account received a warning",
    paragraphs: ["Please review the community guidelines."],
  },
  notification: {
    title: "Your company is verified",
    paragraphs: ["You can now post listings."],
  },
  staff_alert: {
    title: "Daily summary, 2026-11-29",
    paragraphs: ["3 reports waiting", "2 companies to verify"],
  },
  contact_form: {
    topic: "Billing",
    name: "Ravi Kumar",
    email: "ravi@example.com",
    message: "Hello,\n\nI have a question about my invoice.",
  },
  welcome: { firstName: "Asha", audience: "TALENT", link: LINK },
};

async function main(): Promise<void> {
  const out = join(process.cwd(), "email-previews");
  mkdirSync(out, { recursive: true });
  for (const template of EMAIL_TEMPLATES)
    for (const locale of ["en", "hi", "te"] as const) {
      const email = await renderEmail(template, FIXTURES[template] as never, {
        locale,
        unsubscribeUrl:
          "https://truecasting.in/email/unsubscribe?token=preview",
      });
      writeFileSync(join(out, `${template}.${locale}.html`), email.html);
      writeFileSync(
        join(out, `${template}.${locale}.txt`),
        `Subject: ${email.subject}\n\n${email.text}`,
      );
    }
  // biome-ignore lint/suspicious/noConsole: report the generated files to the CLI caller
  console.log(`Rendered ${EMAIL_TEMPLATES.length * 3} emails to ${out}`);
}

void main();
