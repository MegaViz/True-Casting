import { BaseLayout } from "../components/BaseLayout";
import { Cta, Heading, Notice, Paragraph } from "../components/Content";
import { supportLine } from "./OtpEmail";
import type { TemplateProps } from "./types";

export interface PasswordResetEmailProps {
  /** Token travels in the URL fragment, never in server logs. */
  link: string;
}

export const PasswordResetEmail = ({
  t,
  props,
  locale,
}: TemplateProps<PasswordResetEmailProps>) => (
  <BaseLayout
    preview={t("emails.password_reset.subject")}
    locale={locale}
    reason={t("emails.common.reason_security")}
    supportLine={supportLine(t)}
  >
    <Heading>{t("emails.password_reset.subject")}</Heading>
    <Paragraph>{t("emails.password_reset.body")}</Paragraph>
    <Cta href={props.link} label={t("emails.password_reset.cta")} />
    <Notice>{t("emails.common.ignore_if_not_you")}</Notice>
  </BaseLayout>
);
