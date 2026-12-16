import { BaseLayout } from "../components/BaseLayout";
import { DetailList, Heading, Paragraph } from "../components/Content";
import { supportLine } from "./OtpEmail";
import type { TemplateProps } from "./types";

export interface InvoiceEmailProps {
  invoiceNumber: string;
  /** Formatted total, e.g. "₹1,180.00". */
  amount?: string;
}

/** Invoice with the PDF attached (attachment path unchanged). */
export const InvoiceEmail = ({
  t,
  props,
  locale,
}: TemplateProps<InvoiceEmailProps>) => (
  <BaseLayout
    preview={t("emails.invoice.subject", {
      invoiceNumber: props.invoiceNumber,
    })}
    locale={locale}
    reason={t("emails.common.reason_billing")}
    supportLine={supportLine(t)}
  >
    <Heading>
      {t("emails.invoice.subject", { invoiceNumber: props.invoiceNumber })}
    </Heading>
    <Paragraph>
      {t("emails.invoice.body", { invoiceNumber: props.invoiceNumber })}
    </Paragraph>
    <DetailList
      rows={[
        { label: t("emails.invoice.number"), value: props.invoiceNumber },
        ...(props.amount
          ? [{ label: t("emails.invoice.amount"), value: props.amount }]
          : []),
      ]}
    />
    <Paragraph>{t("emails.invoice.attached")}</Paragraph>
  </BaseLayout>
);
