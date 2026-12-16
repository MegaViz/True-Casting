/** Public handle availability and handle-addressed profile pages. */
import { Controller, Get, Req, Res } from "@nestjs/common";
import { z } from "zod";
import { Public } from "../../common/decorators/public.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import {
  ApiDoc,
  ZParam,
  ZQuery,
} from "../../common/decorators/validation.decorators";
import { sendPublicCached } from "../../common/http/http-cache";
import type { HttpReply, HttpRequest } from "../../common/http/http-adapter";
import { handleCheckQuery, handleSuggestQuery } from "../handles/handles.dto";
import { HandlesService } from "../handles/handles.service";
import { PublicProfilesService } from "./public-profiles.service";

const handleParam = z.string().trim().min(1).max(40);
const indexQuery = z
  .object({
    type: z.enum(["talent", "company"]),
    after: z.string().max(40).optional(),
    limit: z.coerce.number().int().min(1).max(2500).default(2500),
  })
  .strict();

@Public()
@Controller("api/v1/public")
export class PublicProfilesController {
  constructor(
    private readonly handles: HandlesService,
    private readonly profiles: PublicProfilesService,
  ) {}

  @RateLimit("handleCheck")
  @ApiDoc({
    summary: "Whether a handle can be claimed, with suggestions when not",
    tags: ["public"],
  })
  @Get("handles/check")
  async check(@ZQuery(handleCheckQuery) query: { handle: string }) {
    return { success: true, data: await this.handles.check(query.handle) };
  }

  @RateLimit("handleCheck")
  @ApiDoc({
    summary: "Free handles derived from a display or company name",
    tags: ["public"],
  })
  @Get("handles/suggestions")
  async suggestions(@ZQuery(handleSuggestQuery) query: { name: string }) {
    return {
      success: true,
      data: { suggestions: await this.handles.suggestions(query.name) },
    };
  }

  @RateLimit("publicRead")
  @ApiDoc({
    summary: "Index of public profile handles (sitemap)",
    tags: ["public"],
  })
  @Get("profiles/index")
  async index(
    @ZQuery(indexQuery) query: z.infer<typeof indexQuery>,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    return sendPublicCached(req, reply, {
      success: true,
      data: await this.profiles.index(query),
    });
  }

  @RateLimit("publicRead")
  @ApiDoc({
    summary:
      "Public profile by handle: live, moved (retired handle) or 404/410",
    tags: ["public"],
  })
  @Get("profiles/:handle")
  async byHandle(
    @ZParam("handle", handleParam) handle: string,
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    return sendPublicCached(req, reply, {
      success: true,
      data: await this.profiles.byHandle(handle),
    });
  }
}
