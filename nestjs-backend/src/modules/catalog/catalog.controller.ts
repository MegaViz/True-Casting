/** Public reference data and app configuration (CDN-cacheable). */
import { Controller, Get, Req, Res } from "@nestjs/common";
import { z } from "zod";
import { Public } from "../../common/decorators/public.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { ApiDoc, ZQuery } from "../../common/decorators/validation.decorators";
import type { HttpReply, HttpRequest } from "../../common/http/http-adapter";
import { sendPublicCached } from "../../common/http/http-cache";
import { resolveLocale } from "../../core/i18n/i18n.service";
import { CatalogService } from "./catalog.service";

const localeQuery = z
  .object({ locale: z.enum(["en", "te", "hi"]).optional() })
  .strict();

@Public()
@Controller("api/v1/public")
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @RateLimit("publicRead")
  @ApiDoc({
    summary:
      "Categories, interests, niches, languages, cities, scene options, body types, disclosures",
    tags: ["public"],
  })
  @Get("catalog")
  async getCatalog(
    @ZQuery(localeQuery) query: { locale?: "en" | "te" | "hi" },
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const locale = resolveLocale(query.locale, req.headers["accept-language"]);
    const data = await this.catalog.catalog(locale);
    const body = { success: true, data };
    if (data.cities.length === 0 || data.languages.length === 0) {
      reply.header("Cache-Control", "no-store");
      return body;
    }
    return sendPublicCached(req, reply, body, { maxAge: 300, sMaxAge: 3600 });
  }

  @RateLimit("publicRead")
  @ApiDoc({
    summary:
      "Minimum app versions, maintenance, feature flags, upload limits, support contacts",
    tags: ["public"],
  })
  @Get("app-config")
  async getAppConfig(
    @Req() req: HttpRequest,
    @Res({ passthrough: true }) reply: HttpReply,
  ) {
    const body = { success: true, data: await this.catalog.appConfig() };
    return sendPublicCached(req, reply, body, { maxAge: 30, sMaxAge: 60 });
  }
}
