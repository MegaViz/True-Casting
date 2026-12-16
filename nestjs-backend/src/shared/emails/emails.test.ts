/** Every template × locale renders with its secrets, under budget, with no third-party hosts. */
import { project } from "../../config/project";
import { decryptField } from "../../core/crypto/field-encryption";
import {
  verifyUnsubscribeToken,
  unsubscribeToken,
} from "../../modules/notifications/unsubscribe-token";
import {
  EMAIL_HTML_BUDGET_BYTES,
  EMAIL_TEMPLATES,
  type EmailTemplate,
  type EmailTemplateProps,
  renderEmail,
} from "./index";
import { isTemplateJob, templateEmail } from "./job";

const LINK = "https://truecasting.in/auth/reset-password#token=abc123";
const FIXTURES: { [K in EmailTemplate]: EmailTemplateProps[K] } = {
  otp: { purpose: "login_code", code: "482913", minutes: 10 },
  password_reset: { link: LINK },
  verify_email: { firstName: "Asha", link: LINK },
  security_alert: {
    variant: "password_changed",
    occurredAt: "2026-11-29T10:00:00.000Z",
    device: "Android app",
  },
  invitation: {
    variant: "team_invite",
    companyName: "Lumen Films",
    link: LINK,
  },
  invoice: { invoiceNumber: "TC/2026/0042", amount: "₹1,180.00" },
  account_status: { title: "Account warned", paragraphs: ["Please review."] },
  notification: { title: "Company verified", paragraphs: ["You are in."] },
  staff_alert: { title: "Daily summary", paragraphs: ["3 reports"] },
  contact_form: {
    topic: "Billing",
    name: "Ravi",
    email: "ravi@example.com",
    message: "Hello\n\nSecond paragraph",
  },
  welcome: { firstName: "Asha", audience: "TALENT", link: LINK },
};

const allowedHosts = new Set([
  new URL(project.url).host,
  new URL(project.logos.emailWordmark).host,
  "truecasting.in",
  "fonts.googleapis.com",
]);

describe("email templates", () => {
  it.each(
    EMAIL_TEMPLATES.flatMap((t) => ["en", "hi", "te"].map((l) => [t, l])),
  )("%s renders in %s", async (template, locale) => {
    const name = template as EmailTemplate;
    const email = await renderEmail(name, FIXTURES[name] as never, {
      locale: locale as "en" | "hi" | "te",
      unsubscribeUrl: "https://truecasting.in/email/unsubscribe?token=x",
    });
    expect(email.subject.length).toBeGreaterThan(3);
    expect(email.subject).not.toMatch(/emails\./);
    expect(email.html).not.toMatch(/emails\.[a-z_]+\./);
    expect(Buffer.byteLength(email.html)).toBeLessThan(EMAIL_HTML_BUDGET_BYTES);
    expect(email.text.length).toBeGreaterThan(20);
    // Hosts the client would fetch or link to (the doctype URL is not a request).
    for (const [, a, b] of email.html.matchAll(
      /(?:src|href)="https?:\/\/([^/"]+)|url\(['"]?https?:\/\/([^/'")]+)/g,
    ))
      expect(allowedHosts).toContain(a ?? b);
    expect(email.html).not.toContain("icons8");
  });

  it("puts the code and link in both parts", async () => {
    const otp = await renderEmail("otp", FIXTURES.otp);
    expect(otp.html).toContain("482913");
    expect(otp.text).toContain("482913");
    const reset = await renderEmail("password_reset", FIXTURES.password_reset);
    expect(reset.html).toContain(LINK.replace("#", "#"));
    expect(reset.text).toContain(LINK);
  });

  it("sets lang from the locale and keeps staff mail in English", async () => {
    const hi = await renderEmail("otp", FIXTURES.otp, { locale: "hi" });
    expect(hi.html).toContain('lang="hi"');
    expect(hi.subject).toBe("आपका साइन-इन कोड");
    const staff = await renderEmail("staff_alert", FIXTURES.staff_alert, {
      locale: "te",
    });
    expect(staff.html).toContain('lang="en"');
  });

  it("shows the unsubscribe link only when given", async () => {
    const without = await renderEmail("notification", FIXTURES.notification);
    expect(without.html).not.toContain("/email/unsubscribe");
    const withLink = await renderEmail("notification", FIXTURES.notification, {
      unsubscribeUrl: "https://truecasting.in/email/unsubscribe?token=x",
    });
    expect(withLink.html).toContain("/email/unsubscribe?token=x");
  });
});

describe("email jobs", () => {
  it("encrypts secrets and keeps the template shape", () => {
    const job = templateEmail(
      "otp",
      "a@example.com",
      { purpose: "login_code", minutes: 10 },
      { secrets: { code: "123456" }, locale: "te" },
    );
    expect(isTemplateJob(job)).toBe(true);
    expect(JSON.stringify(job)).not.toContain("123456");
    expect(decryptField(job.secretsEnc?.code as string)).toBe("123456");
    expect(
      isTemplateJob({ to: "a", subject: "s", heading: "h", paragraphs: [] }),
    ).toBe(false);
  });
});

describe("unsubscribe tokens", () => {
  it("round-trips and rejects tampering", () => {
    const token = unsubscribeToken(
      "0190a0b0-0000-7000-8000-000000000001",
      "MATCHES",
    );
    expect(verifyUnsubscribeToken(token)).toEqual({
      memberId: "0190a0b0-0000-7000-8000-000000000001",
      category: "MATCHES",
    });
    const [payload] = token.split(".");
    const forged = `${Buffer.from("other.MATCHES").toString("base64url")}.${token.split(".")[1]}`;
    expect(verifyUnsubscribeToken(forged)).toBeNull();
    expect(verifyUnsubscribeToken(`${payload}.bad`)).toBeNull();
    expect(verifyUnsubscribeToken("garbage")).toBeNull();
  });
});
