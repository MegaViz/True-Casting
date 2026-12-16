/**
 * CSRF origin gate (G1). Applies to @RequireTrustedOrigin() routes only when
 * the request carries cookies: cookie-authenticated browser requests need an
 * allowed Origin/Referer (a missing one is refused in production), while
 * requests without cookies (Bearer tokens, `X-Client: mobile`) have no
 * ambient credentials to abuse and pass.
 */
import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { validateRequestOrigin } from "../../config/cors.config";
import { envConfig } from "../../config/env.validation";
import { REQUIRE_TRUSTED_ORIGIN_KEY } from "../decorators/trusted-origin.decorator";
import { type HttpRequest, hasCookies } from "../http/http-adapter";

const forbidden = (code: string, message: string) =>
  new HttpException(
    { success: false, error: { code, message } },
    HttpStatus.FORBIDDEN,
  );

@Injectable()
export class TrustedOriginGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== "http") return true;
    const required = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_TRUSTED_ORIGIN_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required) return true;

    const req = context.switchToHttp().getRequest<HttpRequest>();
    if (req.method === "OPTIONS" || !hasCookies(req)) return true;

    const origin = (req.headers.origin ?? req.headers.referer) as
      | string
      | undefined;
    if (!origin) {
      if (envConfig.IS_NODE_PRODUCTION) {
        throw forbidden(
          "CSRF_ORIGIN_REQUIRED",
          "A trusted request origin is required.",
        );
      }
      return true;
    }
    if (!validateRequestOrigin(origin).allowed) {
      throw forbidden("CSRF_ORIGIN_BLOCKED", "Request origin is not allowed.");
    }
    return true;
  }
}
