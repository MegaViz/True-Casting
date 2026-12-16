import { BaseLayout } from "../components/BaseLayout";
import { Cta, Heading, Notice, Paragraph } from "../components/Content";
import { supportLine } from "./OtpEmail";
import type { TemplateProps } from "./types";

export interface InvitationEmailProps {
  variant: "staff_invite" | "team_invite";
  role?: string;
  companyName?: string;
  link: string;
}

/** Staff invites and company team invites. */
export const InvitationEmail = ({
  t,
  props,
  locale,
}: TemplateProps<InvitationEmailProps>) => {
  const params = {
    role: props.role ?? "",
    companyName: props.companyName || t("emails.team_invite.your_company"),
  };
  return (
    <BaseLayout
      preview={t(`emails.${props.variant}.subject`, params)}
      locale={locale}
      reason={t("emails.common.reason_invite")}
      supportLine={supportLine(t)}
    >
      <Heading>{t(`emails.${props.variant}.subject`, params)}</Heading>
      <Paragraph>{t(`emails.${props.variant}.body`, params)}</Paragraph>
      <Cta href={props.link} label={t(`emails.${props.variant}.cta`)} />
      <Notice>{t("emails.common.ignore_invite")}</Notice>
    </BaseLayout>
  );
};
