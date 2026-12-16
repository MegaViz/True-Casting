/**
 * Offensive-term list for the chat moderation matcher (Admin and Support).
 * Every change is audited and broadcast so workers reload their matcher.
 */
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Post,
  Req,
} from "@nestjs/common";
import { z } from "zod";
import type { AuthUser } from "../../common/auth/auth-user";
import { Permission } from "../../common/decorators/access.decorators";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { RateLimit } from "../../common/decorators/rate-limit.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RequireTrustedOrigin } from "../../common/decorators/trusted-origin.decorator";
import { ZBody, ZParam } from "../../common/decorators/validation.decorators";
import { uuid } from "../../common/dto/common.dto";
import { auditActor } from "../../common/http/audit-actor";
import type { HttpRequest } from "../../common/http/http-adapter";
import { type AuditActor, AuditWriter } from "../../core/audit/audit.writer";
import { DomainError } from "../../core/errors/domain-error";
import {
  PrismaService,
  runInTransaction,
} from "../../core/prisma/prisma.service";
import { CHANNELS, RedisService } from "../../core/redis/redis.service";

const termSchema = z
  .object({
    term: z.string().trim().min(2).max(120),
    language: z.enum(["en", "te", "hi", "translit"]),
    match: z.enum(["WORD", "SUBSTRING", "REGEX"]).default("WORD"),
    severity: z.enum(["LOW", "HIGH"]).default("LOW"),
    active: z.boolean().default(true),
  })
  .strict()
  .refine(
    (v) => {
      if (v.match !== "REGEX") return true;
      try {
        new RegExp(v.term, "iu");
        return true;
      } catch {
        return false;
      }
    },
    { message: "Invalid regular expression", path: ["term"] },
  );

@Injectable()
export class OffensiveTermsService {
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditWriter,
    private readonly redis: RedisService,
  ) {}

  list() {
    return this.db.offensiveTerm.findMany({
      orderBy: [{ language: "asc" }, { term: "asc" }],
    });
  }

  async upsert(
    actor: AuditActor & { user: AuthUser },
    input: z.infer<typeof termSchema>,
  ) {
    const row = await runInTransaction(async (tx) => {
      const saved = await tx.offensiveTerm.upsert({
        where: {
          term_language: { term: input.term, language: input.language },
        },
        create: input,
        update: {
          match: input.match,
          severity: input.severity,
          active: input.active,
        },
      });
      await this.audit.write(tx, actor, {
        action: "offensive_term.upsert",
        entityType: "offensive_term",
        entityId: saved.id,
        after: saved,
      });
      return saved;
    });
    await this.redis
      .publish(CHANNELS.offensiveTermsChanged, { at: Date.now() })
      .catch(() => undefined);
    return row;
  }

  async remove(actor: AuditActor & { user: AuthUser }, id: string) {
    await runInTransaction(async (tx) => {
      const before = await tx.offensiveTerm.findUnique({ where: { id } });
      if (!before) throw new DomainError("NOT_FOUND");
      await tx.offensiveTerm.delete({ where: { id } });
      await this.audit.write(tx, actor, {
        action: "offensive_term.delete",
        entityType: "offensive_term",
        entityId: id,
        before,
      });
    });
    await this.redis
      .publish(CHANNELS.offensiveTermsChanged, { at: Date.now() })
      .catch(() => undefined);
  }
}

@Roles("Admin", "Support")
@Permission("offensive_terms.manage")
@Controller("api/v1/admin/offensive-terms")
export class OffensiveTermsController {
  constructor(private readonly terms: OffensiveTermsService) {}

  @Get()
  async list() {
    return { success: true, data: { items: await this.terms.list() } };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(201)
  @Post()
  async upsert(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZBody(termSchema) body: z.infer<typeof termSchema>,
  ) {
    return {
      success: true,
      data: await this.terms.upsert(auditActor(user, req), body),
    };
  }

  @RequireTrustedOrigin()
  @RateLimit("adminWrite")
  @HttpCode(200)
  @Delete(":id")
  async remove(
    @CurrentUser() user: AuthUser,
    @Req() req: HttpRequest,
    @ZParam("id", uuid) id: string,
  ) {
    await this.terms.remove(auditActor(user, req), id);
    return { success: true, message: "Term deleted" };
  }
}
