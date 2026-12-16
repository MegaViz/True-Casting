/**
 * Queue payloads for emails. Producers build `TemplateEmailJob`s with
 * `templateEmail()`; codes and token links are encrypted in the job (S13).
 * `LegacyEmailJob` is the pre-template shape, still accepted by the worker for
 * jobs queued before a deploy (remove one release after the switch).
 */
import type { Locale, NotificationCategory } from "@prisma/client";
import { encryptField } from "../../core/crypto/field-encryption";
import type { EmailTemplate, EmailTemplateProps } from "./index";

type Secret = "code" | "link";
/** Template props minus the secret fields, which travel encrypted. */
export type PublicProps<K extends EmailTemplate> = Omit<
  EmailTemplateProps[K],
  Secret
>;

export interface TemplateEmailJob<K extends EmailTemplate = EmailTemplate> {
  template: K;
  to: string;
  locale?: Locale;
  props: PublicProps<K>;
  secretsEnc?: Partial<Record<Secret, string>>;
  /** Epoch ms after which a (retried) job is dropped: a code must never arrive dead. */
  notAfter?: number;
  notificationId?: string;
  attachmentMediaId?: string;
  attachmentName?: string;
  /** Non-mandatory notification emails carry an unsubscribe link and header (Q-E5). */
  unsubscribe?: { memberId: string; category: NotificationCategory };
  replyTo?: string;
}

export interface LegacyEmailJob {
  to: string;
  subject: string;
  heading: string;
  paragraphs: string[];
  codeEnc?: string;
  cta?: { label: string; href: string };
  ctaEnc?: { label: string; href: string };
  footnote?: string;
  notificationId?: string;
  attachmentMediaId?: string;
  attachmentName?: string;
  notAfter?: number;
}

export type EmailJob = TemplateEmailJob | LegacyEmailJob;

export const isTemplateJob = (job: EmailJob): job is TemplateEmailJob =>
  "template" in job && typeof job.template === "string";

export function templateEmail<K extends EmailTemplate>(
  template: K,
  to: string,
  props: PublicProps<K>,
  options: Omit<
    TemplateEmailJob<K>,
    "template" | "to" | "props" | "secretsEnc"
  > & {
    secrets?: Partial<Record<Secret, string>>;
  } = {},
): TemplateEmailJob<K> & Record<string, unknown> {
  const { secrets, ...rest } = options;
  return {
    template,
    to,
    props,
    ...rest,
    ...(secrets
      ? {
          secretsEnc: Object.fromEntries(
            Object.entries(secrets).map(([key, value]) => [
              key,
              encryptField(value as string),
            ]),
          ),
        }
      : {}),
  };
}
