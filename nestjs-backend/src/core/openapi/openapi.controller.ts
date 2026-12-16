/** GET /api/v1/openapi.json (not served in production). */
import { Controller, Get } from "@nestjs/common";
import { DiscoveryService, Reflector } from "@nestjs/core";
import { Public } from "../../common/decorators/public.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { envConfig } from "../../config/env.validation";
import { DomainError } from "../errors/domain-error";
import { buildOpenApiDocument } from "./openapi";

@Public()
@Controller("api/v1")
export class OpenApiController {
  private cached?: ReturnType<typeof buildOpenApiDocument>;

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly reflector: Reflector,
  ) {}

  @RateLimit("publicRead")
  @Get("openapi.json")
  document() {
    if (envConfig.DEPLOY_ENV === "production")
      throw new DomainError("NOT_FOUND");
    this.cached ??= buildOpenApiDocument(this.discovery, this.reflector);
    return this.cached;
  }
}
