/** Banners (cached per placement and locale) and the landing-page contact form. */
import { templateEmail } from "../../shared/emails/job";
import { Inject, Injectable } from "@nestjs/common";
import type {
  BannerAudience,
  BannerPlacement,
  Locale,
  Prisma,
} from "@prisma/client";
import type { AuthUser } from "../../common/auth/auth-user";
import { envConfig } from "../../config/env.validation";
import {
  CAPTCHA_VERIFIER,
  type CaptchaVerifier,
} from "../../core/adapters/adapters";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { CacheService } from "../../core/cache/cache.service";
import { DomainError } from "../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { QueueService } from "../../core/queue/queue.service";
import { MediaService } from "../media/media.service";

export interface BannerInput {
  title: string;
  imageMediaId: string;
  deepLink?: string | null;
  placement: BannerPlacement;
  audience: BannerAudience;
  locales: Locale[];
  startsAt: string;
  endsAt: string;
  sort: number;
  active: boolean;
}

const BANNERS_TAG = "banners";

@Injectable()
export class ContentService {
  constructor(
    private readonly db: PrismaService,
    private readonly cache: CacheService,
    private readonly media: MediaService,
    private readonly audit: AuditWriter,
    private readonly queues: QueueService,
    @Inject(CAPTCHA_VERIFIER) private readonly captcha: CaptchaVerifier,
  ) {}

  async banners(user: AuthUser, placement: BannerPlacement) {
    const audience: BannerAudience =
      user.accountType === "COMPANY" ? "COMPANY" : "TALENT";
    return this.publicBanners(placement, user.locale, audience);
  }

  async publicBanners(
    placement: BannerPlacement,
    locale: Locale,
    audience: BannerAudience,
  ) {
    return this.cache.getOrSet(
      `banners:${placement}:${locale}:${audience}`,
      300,
      async () => {
        const now = new Date();
        const rows = await this.db.banner.findMany({
          where: {
            placement,
            active: true,
            startsAt: { lte: now },
            endsAt: { gt: now },
            audience: { in: ["ALL", audience] },
            OR: [{ locales: { isEmpty: true } }, { locales: { has: locale } }],
          },
          orderBy: [{ sort: "asc" }, { startsAt: "desc" }],
          take: 10,
        });
        const images = await this.media.viewsByIds(
          rows.map((r) => r.imageMediaId),
        );
        return rows.map((row) => ({
          id: row.id,
          title: row.title,
          deepLink: row.deepLink,
          image: images.get(row.imageMediaId) ?? null,
          endsAt: row.endsAt,
        }));
      },
      [BANNERS_TAG],
    );
  }

  // ------------------------------------------------------------------ admin CRUD

  async adminList() {
    return this.db.banner.findMany({
      orderBy: [{ placement: "asc" }, { sort: "asc" }],
    });
  }

  private data(
    input: BannerInput,
  ): Omit<Prisma.BannerUncheckedCreateInput, "createdBy"> {
    return {
      title: input.title,
      imageMediaId: input.imageMediaId,
      deepLink: input.deepLink ?? null,
      placement: input.placement,
      audience: input.audience,
      locales: input.locales,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      sort: input.sort,
      active: input.active,
    };
  }

  async create(actor: AuditActor & { user: AuthUser }, input: BannerInput) {
    await this.media.assertUsable(
      actor.user.id,
      [input.imageMediaId],
      ["BANNER"],
    );
    const banner = await runInTransaction(async (tx) => {
      const created = await tx.banner.create({
        data: { ...this.data(input), createdBy: actor.user.id },
      });
      await this.audit.write(tx, actor, {
        action: "banner.create",
        entityType: "banner",
        entityId: created.id,
        after: created,
      });
      return created;
    });
    await this.cache.delByTag(BANNERS_TAG);
    return banner;
  }

  async update(
    actor: AuditActor & { user: AuthUser },
    bannerId: string,
    input: BannerInput,
  ) {
    const before = await this.db.banner.findUnique({ where: { id: bannerId } });
    if (!before) throw new DomainError("NOT_FOUND");
    if (input.imageMediaId !== before.imageMediaId)
      await this.media.assertUsable(
        actor.user.id,
        [input.imageMediaId],
        ["BANNER"],
      );
    const banner = await runInTransaction(async (tx) => {
      const updated = await tx.banner.update({
        where: { id: bannerId },
        data: this.data(input),
      });
      await this.audit.write(tx, actor, {
        action: "banner.update",
        entityType: "banner",
        entityId: bannerId,
        before,
        after: updated,
      });
      return updated;
    });
    await this.cache.delByTag(BANNERS_TAG);
    return banner;
  }

  async remove(actor: AuditActor & { user: AuthUser }, bannerId: string) {
    const before = await this.db.banner.findUnique({ where: { id: bannerId } });
    if (!before) throw new DomainError("NOT_FOUND");
    await runInTransaction(async (tx) => {
      await tx.banner.delete({ where: { id: bannerId } });
      await this.audit.write(tx, actor, {
        action: "banner.delete",
        entityType: "banner",
        entityId: bannerId,
        before,
      });
    });
    await this.cache.delByTag(BANNERS_TAG);
  }

  // ------------------------------------------------------------------ contact form

  async contact(
    input: {
      name: string;
      email: string;
      topic: string;
      message: string;
      captchaToken?: string;
    },
    ip: string,
  ) {
    if (!(await this.captcha.verify(input.captchaToken, ip)))
      throw new DomainError("FORBIDDEN");
    await this.queues.add(
      "email.send",
      templateEmail(
        "contact_form",
        envConfig.SUPPORT_EMAIL,
        {
          topic: input.topic,
          name: input.name,
          email: input.email,
          message: input.message,
        },
        // Replies go straight to the person who wrote (Q-E7).
        { replyTo: input.email },
      ),
    );
    return { received: true };
  }
}
