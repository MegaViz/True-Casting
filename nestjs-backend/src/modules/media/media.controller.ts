/** /api/v1/media: presigned uploads (single or multipart with resume) and viewing. */
import { Controller, Get, HttpCode, Post } from "@nestjs/common";
import type { AuthUser } from "../../common/auth/auth-user";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import {
  ApiDoc,
  ZBody,
  ZParam,
} from "../../common/decorators/validation.decorators";
import { uuid } from "../../common/dto/common.dto";
import {
  type CompleteUploadDto,
  type CreateUploadDto,
  completeSchema,
  createUploadSchema,
  partsSchema,
} from "./dto/media.dto";
import { MediaProcessor } from "./media.processor";
import { MediaService } from "./media.service";

@Controller("api/v1/media")
export class MediaController {
  constructor(
    private readonly media: MediaService,
    private readonly processor: MediaProcessor,
  ) {}

  @RequireTrustedOrigin()
  @RateLimit("uploadInit")
  @HttpCode(201)
  @ApiDoc({
    summary:
      "Start an upload: presigned PUT under 8 MB, multipart (8 MB parts) above",
    tags: ["media"],
  })
  @Post("uploads")
  async create(
    @CurrentUser() user: AuthUser,
    @ZBody(createUploadSchema) body: CreateUploadDto,
  ) {
    return { success: true, data: await this.media.createUpload(user, body) };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Re-issue part URLs to resume or retry a multipart upload",
    tags: ["media"],
  })
  @Post("uploads/:id/parts")
  async parts(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(partsSchema) body: { partNumbers: number[] },
  ) {
    return {
      success: true,
      data: await this.media.reissueParts(user, id, body.partNumbers),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("memberWrite")
  @HttpCode(200)
  @ApiDoc({
    summary: "Finish an upload; processing is queued",
    tags: ["media"],
  })
  @Post("uploads/:id/complete")
  async complete(
    @CurrentUser() user: AuthUser,
    @ZParam("id", uuid) id: string,
    @ZBody(completeSchema) body: CompleteUploadDto,
  ) {
    const data = await this.media.complete(user, id, body);
    this.processor.processInDevelopment(data);
    return { success: true, data };
  }

  @ApiDoc({
    summary: "Status and URLs (CDN or 10-minute presigned) for the owner",
    tags: ["media"],
  })
  @Get(":id")
  async get(@CurrentUser() user: AuthUser, @ZParam("id", uuid) id: string) {
    const data = await this.media.get(user, id);
    // Non-owners can only read READY assets.
    this.processor.processInDevelopment(data);
    return { success: true, data };
  }
}
