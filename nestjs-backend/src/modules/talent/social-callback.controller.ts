/** Where YouTube and Meta send the browser back after the member agrees. */
import { Controller, Get, Res } from "@nestjs/common";
import type { SocialPlatform } from "@prisma/client";
import { z } from "zod";
import { Public } from "../../common/decorators/public.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import {
  ApiDoc,
  ZParam,
  ZQuery,
} from "../../common/decorators/validation.decorators";
import type { HttpReply } from "../../common/http/http-adapter";
import { platformParam } from "./dto/talent.dto";
import { SocialConnectService } from "./social-connect.service";

// Providers append their own parameters, so unknown keys are dropped, not refused.
const callbackQuery = z.object({
  state: z.string().max(200).optional(),
  code: z.string().max(4096).optional(),
});

@Controller("api/v1/social/callback")
export class SocialCallbackController {
  constructor(private readonly social: SocialConnectService) {}

  @Public()
  @RateLimit("publicRead")
  @ApiDoc({ summary: "OAuth callback (single-use state)", tags: ["talent"] })
  @Get(":platform")
  async callback(
    @ZParam("platform", platformParam) platform: SocialPlatform,
    @ZQuery(callbackQuery) query: z.infer<typeof callbackQuery>,
    @Res() reply: HttpReply,
  ) {
    const url = await this.social.callback(platform, query);
    return reply
      .header("cache-control", "no-store")
      .header("referrer-policy", "no-referrer")
      .redirect(url, 302);
  }
}
