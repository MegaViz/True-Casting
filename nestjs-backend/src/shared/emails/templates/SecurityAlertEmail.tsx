import { BaseLayout } from "../components/BaseLayout";
import {
  Cta,
  DetailList,
  Heading,
  Notice,
  Paragraph,
} from "../components/Content";
import { supportLine } from "./OtpEmail";
import { formatWhen, type TemplateProps } from "./types";

export type SecurityVariant =
  | "password_changed"
  | "mfa_changed"
  | "mfa_locked"
  | "mfa_reset"
  | "email_changed"
  | "staff_email_changed";

export interface SecurityAlertEmailProps {
  variant: SecurityVariant;
  /** ISO time of the change; defaults to the send time. */
  occurredAt?: string;
  /** Device type only (Q-E3), e.g. "Android app" or "Web browser". */
  device?: string;
  link?: string;
}

/** One template, one variant per security event: what changed and when. */
export const SecurityAlertEmail = ({
  t,
  props,
  locale,
}: TemplateProps<SecurityAlertEmailProps>) => (
  <BaseLayout
    preview={t(`emails.${props.variant}.subject`)}
    locale={locale}
    reason={t("emails.common.reason_security")}
    supportLine={supportLine(t)}
  >
    <Heading>{t(`emails.${props.variant}.subject`)}</Heading>
    <Paragraph>{t(`emails.${props.variant}.body`)}</Paragraph>
    <DetailList
      rows={[
        {
          label: t("emails.common.when"),
          value: formatWhen(props.occurredAt, locale),
        },
        ...(props.device
          ? [{ label: t("emails.common.device"), value: props.device }]
          : []),
      ]}
    />
    {props.link ? (
      <Cta href={props.link} label={t("emails.password_reset.cta")} />
    ) : null}
    <Notice>{t("emails.common.not_you_security")}</Notice>
  </BaseLayout>
);
