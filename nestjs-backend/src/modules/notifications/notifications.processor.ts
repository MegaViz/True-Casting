/**
 * Worker handlers: notify.dispatch, email.send (Resend), sms.send (OTP
 * adapter) and notification retention. Codes in job data are encrypted.
 */
import { Inject, Injectable, type OnModuleInit } from "@nestjs/common";
import { OTP_SENDER, type OtpSender } from "../../core/adapters/adapters";
import { decryptField } from "../../core/crypto/field-encryption";
import type { NotificationIntent } from "../../core/events/domain-events";
import { JobRegistry } from "../../core/queue/job-registry";
import type { NotificationCategory } from "@prisma/client";
import { envConfig } from "../../config/env.validation";
import { project } from "../../config/project";
import {
  type EmailJob,
  isTemplateJob,
  type LegacyEmailJob,
  type TemplateEmailJob,
} from "../../shared/emails/job";
import type { EmailTemplateProps } from "../../shared/emails";
import { sendTemplatedEmail } from "../email/email.service";
import { MediaService } from "../media/media.service";
import { NotificationsService } from "./notifications.service";
import { unsubscribeToken } from "./unsubscribe-token";

export type { EmailJob } from "../../shared/emails/job";

/** Pre-template job shape → NotificationEmail props (jobs queued before the deploy). */
function legacyProps(job: LegacyEmailJob): EmailTemplateProps["notification"] {
  const cta = job.ctaEnc
    ? { link: decryptField(job.ctaEnc.href), ctaLabel: job.ctaEnc.label }
    : job.cta
      ? { link: job.cta.href, ctaLabel: job.cta.label }
      : {};
  return {
    title: job.heading,
    paragraphs: job.footnote
      ? [...job.paragraphs, job.footnote]
      : job.paragraphs,
    code: job.codeEnc ? decryptField(job.codeEnc) : undefined,
    ...cta,
  };
}

/** Public URLs for an unsubscribe token: the web confirmation page and the one-click API endpoint. */
function unsubscribeUrls(memberId: string, category: NotificationCategory) {
  const token = encodeURIComponent(unsubscribeToken(memberId, category));
  return {
    unsubscribeUrl: `${(envConfig.FRONTEND_URL || project.url).replace(/\/$/, "")}/auth/unsubscribe?token=${token}`,
    unsubscribePostUrl: `${(envConfig.BACKEND_URL || envConfig.FRONTEND_URL || project.url).replace(/\/$/, "")}/api/v1/email/unsubscribe?token=${token}`,
  };
}

@Injectable()
export class NotificationsProcessor implements OnModuleInit {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly media: MediaService,
    private readonly registry: JobRegistry,
    @Inject(OTP_SENDER) private readonly otp: OtpSender,
  ) {}

  onModuleInit(): void {
    this.registry.register("notify.dispatch", async (data) => {
      const intent = data as unknown as NotificationIntent & {
        eventId?: string;
        intentIndex?: number;
        dedupeKey?: string;
      };
      await this.notifications.dispatch(
        intent,
        intent.dedupeKey ?? `outbox:${intent.eventId}:${intent.intentIndex}`,
      );
    });
    // Fan-out events (listing matches): one job carries a batch of intents.
    this.registry.register("notify.dispatchMany", async (data) => {
      await this.notifications.dispatchMany(
        (data.items as { intent: NotificationIntent; dedupeKey: string }[]) ??
          [],
      );
    });
    this.registry.register("email.send", (data) =>
      this.sendEmail(data as unknown as EmailJob),
    );
    this.registry.register("auth.email", (data) =>
      this.sendEmail(data as unknown as EmailJob),
    );
    this.registry.register("sms.send", async (data) => {
      await this.otp.send(
        String(data.phone),
        decryptField(String(data.codeEnc)),
        "en",
      );
    });
    this.registry.register("notifications.retention", () =>
      this.notifications.purgeOld(),
    );
  }

  /** Throws on failure so BullMQ retries with backoff. Accepts both job shapes. */
  async sendEmail(job: EmailJob): Promise<void> {
    if (job.notAfter && Date.now() > job.notAfter) return;
    const attachments = job.attachmentMediaId
      ? await this.attachment(job.attachmentMediaId, job.attachmentName)
      : undefined;
    const ok = isTemplateJob(job)
      ? await this.sendTemplate(job, attachments)
      : await sendTemplatedEmail(job.to, "notification", legacyProps(job), {
          attachments,
        });
    if (job.notificationId)
      await this.notifications.recordDelivery(
        job.notificationId,
        "EMAIL",
        ok ? "SENT" : "FAILED",
      );
    if (!ok) throw new Error("Email delivery failed");
  }

  private sendTemplate(
    job: TemplateEmailJob,
    attachments: { filename: string; content: Buffer }[] | undefined,
  ): Promise<boolean> {
    const secrets = Object.fromEntries(
      Object.entries(job.secretsEnc ?? {}).map(([key, value]) => [
        key,
        decryptField(value as string),
      ]),
    );
    const props = {
      ...job.props,
      ...secrets,
    } as EmailTemplateProps[typeof job.template];
    return sendTemplatedEmail(job.to, job.template, props, {
      locale: job.locale,
      attachments,
      replyTo: job.replyTo,
      ...(job.unsubscribe
        ? unsubscribeUrls(job.unsubscribe.memberId, job.unsubscribe.category)
        : {}),
    });
  }

  private async attachment(mediaId: string, name?: string) {
    const body = await this.media.readSystemFile(mediaId);
    return body
      ? [{ filename: name ?? "attachment.pdf", content: body }]
      : undefined;
  }
}
