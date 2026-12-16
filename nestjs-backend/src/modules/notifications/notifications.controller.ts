/** In-app notification feed and channel preferences. */
import { Controller, Get, HttpCode, Post, Put } from "@nestjs/common";
import { z } from "zod";
import { type AuthUser, isStaff } from "../../common/auth/auth-user";
import {
  AllowSuspended,
  AllowWithoutMfa,
} from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/public.decorator";
import { DomainError } from "../../core/errors/domain-error";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
  ZQuery,
} from "../../common/decorators/validation.decorators";
import { cursorQuery } from "../../common/dto/common.dto";
import {
  NotificationsService,
  PREFERENCE_CATEGORIES,
  PREFERENCE_CHANNELS,
  STAFF_CATEGORIES,
} from "./notifications.service";
import { verifyUnsubscribeToken } from "./unsubscribe-token";

const unsubscribeQuery = z
  .object({ token: z.string().trim().min(20).max(300) })
  .strict();

const listQuery = z.object(cursorQuery).strict();
const readSchema = z
  .object({
    ids: z.array(z.uuid()).min(1).max(200).optional(),
    all: z.literal(true).optional(),
  })
  .strict()
  .refine((v) => Boolean(v.ids) !== Boolean(v.all), {
    message: "Send ids or all: true",
    path: ["ids"],
  });
const preferencesSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            channel: z.enum(PREFERENCE_CHANNELS as [string, ...string[]]),
            category: z.enum([
              ...PREFERENCE_CATEGORIES,
              ...STAFF_CATEGORIES,
            ] as [string, ...string[]]),
            enabled: z.boolean(),
          })
          .strict(),
      )
      .min(1)
      .max(30),
  })
  .strict();
type PreferencesDto = {
  items: {
    channel: (typeof PREFERENCE_CHANNELS)[number];
    category: (typeof PREFERENCE_CATEGORIES)[number];
    enabled: boolean;
  }[];
};

@Controller("api/v1")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @AllowSuspended()
  @AllowWithoutMfa()
  @ApiDoc({
    summary:
      "Notification feed, newest first (rendered in the member's locale)",
    tags: ["notifications"],
  })
  @Get("notifications")
  async list(
    @CurrentUser() user: AuthUser,
    @ZQuery(listQuery) query: z.infer<typeof listQuery>,
  ) {
    return {
      success: true,
      data: await this.notifications.list(
        user.id,
        user.locale,
        query.cursor,
        query.limit,
      ),
    };
  }

  @AllowSuspended()
  @AllowWithoutMfa()
  @Get("notifications/unread-count")
  async unread(@CurrentUser() user: AuthUser) {
    return {
      success: true,
      data: { notifications: await this.notifications.unreadCount(user.id) },
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @AllowSuspended()
  @AllowWithoutMfa()
  @HttpCode(200)
  @Post("notifications/read")
  async read(
    @CurrentUser() user: AuthUser,
    @ZBody(readSchema) body: { ids?: string[]; all?: true },
  ) {
    return {
      success: true,
      data: { updated: await this.notifications.markRead(user.id, body) },
    };
  }

  @AllowSuspended()
  @Get("me/notification-preferences")
  async preferences(@CurrentUser() user: AuthUser) {
    return {
      success: true,
      data: {
        items: await this.notifications.preferences(user.id, isStaff(user)),
      },
    };
  }

  /** What an unsubscribe link would switch off (for the confirmation page). */
  @Public()
  @RateLimit("global")
  @ApiDoc({
    summary: "Inspect an email unsubscribe token",
    tags: ["notifications"],
  })
  @Get("email/unsubscribe")
  inspectUnsubscribe(@ZQuery(unsubscribeQuery) query: { token: string }) {
    const parsed = verifyUnsubscribeToken(query.token);
    if (!parsed) throw new DomainError("UNSUBSCRIBE_LINK_INVALID");
    return { success: true, data: { category: parsed.category } };
  }

  /**
   * One-click unsubscribe (RFC 8058): mail providers POST without cookies or
   * an Origin, so the signed token is the only authority. Idempotent.
   */
  @Public()
  @RateLimit("global")
  @HttpCode(200)
  @ApiDoc({
    summary: "Turn one email notification category off",
    tags: ["notifications"],
  })
  @Post("email/unsubscribe")
  async unsubscribe(@ZQuery(unsubscribeQuery) query: { token: string }) {
    const parsed = verifyUnsubscribeToken(query.token);
    if (!parsed) throw new DomainError("UNSUBSCRIBE_LINK_INVALID");
    await this.notifications.unsubscribeEmail(parsed.memberId, parsed.category);
    return {
      success: true,
      data: { category: parsed.category, enabled: false },
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @AllowSuspended()
  @Put("me/notification-preferences")
  async setPreferences(
    @CurrentUser() user: AuthUser,
    @ZBody(preferencesSchema) body: PreferencesDto,
  ) {
    return {
      success: true,
      data: {
        items: await this.notifications.setPreferences(
          user.id,
          body.items,
          isStaff(user),
        ),
      },
    };
  }
}
