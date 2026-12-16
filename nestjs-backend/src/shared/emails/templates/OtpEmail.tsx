import { BaseLayout } from "../components/BaseLayout";
import { CodeBlock, Heading, Notice, Paragraph } from "../components/Content";
import type { TemplateProps } from "./types";

export type OtpPurpose =
  | "login_code"
  | "confirm_code"
  | "work_email_code"
  | "staff_email_code";

export interface OtpEmailProps {
  purpose: OtpPurpose;
  code: string;
  minutes: number;
}

/** Sign-in, confirmation, work-email and staff new-email codes. No CTA. */
export const OtpEmail = ({
  t,
  props,
  locale,
}: TemplateProps<OtpEmailProps>) => (
  <BaseLayout
    preview={t(`emails.${props.purpose}.subject`)}
    locale={locale}
    reason={t("emails.common.reason_security")}
    supportLine={supportLine(t)}
  >
    <Heading>{t(`emails.${props.purpose}.subject`)}</Heading>
    <Paragraph>{t(`emails.${props.purpose}.body`)}</Paragraph>
    <CodeBlock
      code={props.code}
      expiry={t("emails.common.expires_minutes", { minutes: props.minutes })}
    />
    <Notice>{t("emails.common.never_share")}</Notice>
  </BaseLayout>
);

export const supportLine = (t: TemplateProps<unknown>["t"]) => ({
  privacy: t("emails.common.privacy"),
  unsubscribe: t("emails.common.unsubscribe"),
  help: t("emails.common.help"),
});
