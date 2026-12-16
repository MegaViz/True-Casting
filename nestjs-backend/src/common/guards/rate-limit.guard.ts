/**
 * Redis-backed rate limiting (GCRA), shared by every api process.
 *
 * RateLimitGuard runs before authentication: the `global` IP policy (a looser
 * one when a Bearer token is present, so CGNAT users are keyed by member
 * after auth instead) plus the route's ip / ipIdentifier policies.
 * MemberRateLimitGuard runs after authentication: `globalMember` plus the
 * route's member policies. Both emit RateLimit-* headers and 429 RATE_LIMITED.
 */
import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { requestContext } from "../../core/observability/request-context";
import {
  RATE_LIMIT_EXCLUDED_PATHS,
  RATE_LIMIT_EXCLUDED_PREFIXES,
  RATE_LIMIT_POLICIES,
  type RateLimitKeyKind,
  type RateLimitPolicyName,
} from "../../core/rate-limit/policies";
import {
  RateLimiterService,
  type RateLimitResult,
} from "../../core/rate-limit/rate-limiter.service";
import { RATE_LIMIT_KEY } from "../decorators/rate-limit.decorator";
import {
  clientIp,
  type HttpReply,
  type HttpRequest,
  setResponseHeader,
} from "../http/http-adapter";
import { bearerToken } from "./jwt-auth.guard";

function isExcluded(req: HttpRequest): boolean {
  const path = String(req.url ?? "").split("?")[0] ?? "";
  return (
    req.method === "OPTIONS" ||
    RATE_LIMIT_EXCLUDED_PATHS.has(path) ||
    RATE_LIMIT_EXCLUDED_PREFIXES.some((prefix) => path.startsWith(prefix))
  );
}

function identifierFrom(body: unknown): string {
  const record = (body ?? {}) as Record<string, unknown>;
  const value =
    record.identifier ?? record.email ?? record.usernameOrEmail ?? record.phone;
  return typeof value === "string"
    ? value.trim().toLowerCase().slice(0, 254)
    : "";
}

abstract class BaseRateLimitGuard implements CanActivate {
  constructor(
    protected readonly reflector: Reflector,
    protected readonly limiter: RateLimiterService,
  ) {}

  protected abstract kinds: RateLimitKeyKind[];
  protected abstract base(req: HttpRequest): RateLimitPolicyName[];
  protected abstract keyFor(
    kind: RateLimitKeyKind,
    req: HttpRequest,
  ): string | undefined;

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Socket events are limited inside the services they call (e.g. chatSend).
    if (context.getType() !== "http") return true;
    const http = context.switchToHttp();
    const req = http.getRequest<HttpRequest>();
    if (isExcluded(req)) return true;

    const named =
      this.reflector.getAllAndOverride<RateLimitPolicyName[]>(RATE_LIMIT_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    const policies = [
      ...this.base(req),
      ...named.filter((name) =>
        this.kinds.includes(RATE_LIMIT_POLICIES[name].key),
      ),
    ];

    const items: { name: RateLimitPolicyName; key: string }[] = [];
    for (const name of policies) {
      const key = this.keyFor(RATE_LIMIT_POLICIES[name].key, req);
      if (key !== undefined) items.push({ name, key });
    }
    const start = performance.now();
    const result = await this.limiter.consumeMany(items);
    requestContext.addGuard(performance.now() - start);
    if (!result.allowed) this.reject(http.getResponse<HttpReply>(), result);
    if (result.limit > 0) this.headers(http.getResponse<HttpReply>(), result);
    return true;
  }

  private headers(reply: HttpReply, result: RateLimitResult): void {
    setResponseHeader(reply, "RateLimit-Limit", result.limit);
    setResponseHeader(reply, "RateLimit-Remaining", result.remaining);
    setResponseHeader(
      reply,
      "RateLimit-Reset",
      Math.ceil(result.resetMs / 1000),
    );
  }

  private reject(reply: HttpReply, result: RateLimitResult): never {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil(result.retryAfterMs / 1000),
    );
    this.headers(reply, result);
    setResponseHeader(reply, "Retry-After", retryAfterSeconds);
    throw new HttpException(
      {
        success: false,
        error: {
          code: "RATE_LIMITED",
          message: "Too many requests. Please try again later.",
          details: { retryAfterSeconds },
        },
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

@Injectable()
export class RateLimitGuard extends BaseRateLimitGuard {
  protected kinds: RateLimitKeyKind[] = ["ip", "ipIdentifier"];

  constructor(reflector: Reflector, limiter: RateLimiterService) {
    super(reflector, limiter);
  }

  protected base(req: HttpRequest): RateLimitPolicyName[] {
    return [bearerToken(req) ? "globalBearerIp" : "global"];
  }

  protected keyFor(
    kind: RateLimitKeyKind,
    req: HttpRequest,
  ): string | undefined {
    if (kind === "ip") return clientIp(req);
    if (kind === "ipIdentifier")
      return `${clientIp(req)}:${identifierFrom(req.body)}`;
    return undefined;
  }
}

@Injectable()
export class MemberRateLimitGuard extends BaseRateLimitGuard {
  protected kinds: RateLimitKeyKind[] = ["member"];

  constructor(reflector: Reflector, limiter: RateLimiterService) {
    super(reflector, limiter);
  }

  protected base(req: HttpRequest): RateLimitPolicyName[] {
    return req.user ? ["globalMember"] : [];
  }

  protected keyFor(
    kind: RateLimitKeyKind,
    req: HttpRequest,
  ): string | undefined {
    return kind === "member" ? req.user?.id : undefined;
  }
}
