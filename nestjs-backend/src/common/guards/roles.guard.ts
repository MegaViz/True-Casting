/** Enforces @Roles(...) against the principal resolved by JwtAuthGuard. */
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { MemberRole } from "@prisma/client";
import { DomainError } from "../../core/errors/domain-error";
import { ROLES_KEY } from "../decorators/roles.decorator";
import type { HttpRequest } from "../http/http-adapter";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== "http") return true;
    const roles = this.reflector.getAllAndOverride<MemberRole[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!roles || roles.length === 0) return true;

    const user = context.switchToHttp().getRequest<HttpRequest>().user;
    if (!user) throw new DomainError("AUTH_REQUIRED");
    if (!roles.includes(user.role)) throw new DomainError("FORBIDDEN");
    return true;
  }
}
