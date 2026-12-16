/**
 * Title/body templates fed by notifications or internal producers:
 * AccountStatusEmail (mandatory, no unsubscribe), NotificationEmail
 * (unsubscribe link, Q-E5), StaffAlertEmail (internal) and ContactFormEmail.
 */
import { BaseLayout } from "../components/BaseLayout";
import {
  CodeBlock,
  Cta,
  DetailList,
  Heading,
  Paragraph,
} from "../components/Content";
import { supportLine } from "./OtpEmail";
import type { TemplateProps } from "./types";

export interface MessageEmailProps {
  title: string;
  paragraphs: string[];
  link?: string;
  ctaLabel?: string;
  /** Legacy job shape only: a code rendered in the code well. */
  code?: string;
}

const Body = ({
  t,
  props,
}: Pick<TemplateProps<MessageEmailProps>, "t" | "props">) => (
  <>
    <Heading>{props.title}</Heading>
    {props.paragraphs.map((paragraph) => (
      <Paragraph key={paragraph}>{paragraph}</Paragraph>
    ))}
    {props.code ? (
      <CodeBlock code={props.code} expiry={t("emails.common.never_share")} />
    ) : null}
    {props.link ? (
      <Cta
        href={props.link}
        label={props.ctaLabel ?? t("emails.common.open")}
      />
    ) : null}
  </>
);

export const AccountStatusEmail = ({
  t,
  props,
  locale,
}: TemplateProps<MessageEmailProps>) => (
  <BaseLayout
    preview={props.title}
    locale={locale}
    reason={t("emails.common.reason_account")}
    supportLine={supportLine(t)}
  >
    <Body t={t} props={props} />
  </BaseLayout>
);

export const NotificationEmail = ({
  t,
  props,
  locale,
  unsubscribeUrl,
}: TemplateProps<MessageEmailProps>) => (
  <BaseLayout
    preview={props.title}
    locale={locale}
    reason={t("emails.common.reason_notification")}
    supportLine={supportLine(t)}
    unsubscribeUrl={unsubscribeUrl}
  >
    <Body t={t} props={props} />
  </BaseLayout>
);

/** Staff-only mail stays English (Q-E2) and plain. */
export const StaffAlertEmail = ({
  t,
  props,
  locale,
}: TemplateProps<MessageEmailProps>) => (
  <BaseLayout
    preview={props.title}
    locale={locale}
    reason={t("emails.common.reason_staff")}
    supportLine={supportLine(t)}
  >
    <Body t={t} props={props} />
  </BaseLayout>
);

export interface ContactFormEmailProps {
  topic: string;
  name: string;
  email: string;
  message: string;
}

/** Internal: the reply-to header is the sender (Q-E7). */
export const ContactFormEmail = ({
  t,
  props,
  locale,
}: TemplateProps<ContactFormEmailProps>) => (
  <BaseLayout
    preview={t("emails.contact.subject", { topic: props.topic })}
    locale={locale}
    reason={t("emails.common.reason_staff")}
    supportLine={supportLine(t)}
  >
    <Heading>{t("emails.contact.subject", { topic: props.topic })}</Heading>
    <DetailList
      rows={[
        { label: t("emails.contact.from"), value: props.name },
        { label: t("emails.contact.email"), value: props.email },
      ]}
    />
    {props.message.split(/\n{2,}/).map((paragraph) => (
      <Paragraph key={paragraph}>{paragraph}</Paragraph>
    ))}
  </BaseLayout>
);
