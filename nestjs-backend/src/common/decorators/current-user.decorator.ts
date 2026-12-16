import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { AuthUser } from "../auth/auth-user";
import type { HttpRequest } from "../http/http-adapter";

/** The authenticated principal (session snapshot) set by JwtAuthGuard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest<HttpRequest>().user as AuthUser,
);
