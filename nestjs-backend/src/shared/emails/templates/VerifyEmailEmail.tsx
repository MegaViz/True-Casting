import { BaseLayout } from "../components/BaseLayout";
import { Cta, Heading, Notice, Paragraph } from "../components/Content";
import { supportLine } from "./OtpEmail";
import type { TemplateProps } from "./types";

export interface VerifyEmailEmailProps {
  firstName?: string;
  link: string;
}

export const VerifyEmailEmail = ({
  t,
  props,
  locale,
}: TemplateProps<VerifyEmailEmailProps>) => (
  <BaseLayout
    preview={t("emails.verify_email.subject")}
    locale={locale}
    reason={t("emails.common.reason_account")}
    supportLine={supportLine(t)}
  >
    <Heading>{t("emails.verify_email.subject")}</Heading>
    {props.firstName ? (
      <Paragraph>
        {t("emails.common.greeting", { name: props.firstName })}
      </Paragraph>
    ) : null}
    <Paragraph>{t("emails.verify_email.body")}</Paragraph>
    <Cta href={props.link} label={t("emails.verify_email.cta")} />
    <Notice>{t("emails.common.ignore_if_not_you")}</Notice>
  </BaseLayout>
);
