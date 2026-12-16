import { BaseLayout } from "../components/BaseLayout";
import { Cta, Heading, Paragraph } from "../components/Content";
import { supportLine } from "./OtpEmail";
import type { TemplateProps } from "./types";

export interface WelcomeEmailProps {
  firstName?: string;
  /** One variant per account type (Q-E1). */
  audience: "TALENT" | "COMPANY";
  link: string;
}

/** Sent once, when staff approve the account (talent ID or company verification). */
export const WelcomeEmail = ({
  t,
  props,
  locale,
}: TemplateProps<WelcomeEmailProps>) => {
  const variant = props.audience === "COMPANY" ? "company" : "talent";
  return (
    <BaseLayout
      preview={t(`emails.welcome.${variant}.subject`)}
      locale={locale}
      reason={t("emails.common.reason_account")}
      supportLine={supportLine(t)}
    >
      <Heading>{t(`emails.welcome.${variant}.subject`)}</Heading>
      {props.firstName ? (
        <Paragraph>
          {t("emails.common.greeting", { name: props.firstName })}
        </Paragraph>
      ) : null}
      <Paragraph>{t(`emails.welcome.${variant}.body`)}</Paragraph>
      <Paragraph>{t(`emails.welcome.${variant}.next`)}</Paragraph>
      <Cta href={props.link} label={t(`emails.welcome.${variant}.cta`)} />
    </BaseLayout>
  );
};
