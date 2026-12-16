/**
 * Global authentication guard. Routes are protected unless marked @Public().
 * Verifies the Bearer access token, then checks it against the session
 * snapshot (member state + live refresh family, cached 60 s, invalidated on
 * every revocation) so deactivation, password resets and sign-out take
 * effect immediately instead of when the access token expires.
 */
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { DomainError } from "../../core/errors/domain-error";
import { requestContext } from "../../core/observability/request-context";
import { SessionService } from "../../core/session/session.service";
import { verifyAccessToken } from "../../shared/utils/auth-token.util";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";
import type { HttpRequest } from "../http/http-adapter";

export function bearerToken(
  req: Pick<HttpRequest, "headers">,
): string | undefined {
  const header = req.headers.authorization;
  const [scheme, token] = typeof header === "string" ? header.split(" ") : [];
  return scheme?.toLowerCase() === "bearer" && token ? token : undefined;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Socket.io gateways authenticate at the handshake (ChatGateway).
    if (context.getType() !== "http") return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<HttpRequest>();
    const token = bearerToken(req);
    if (!token) throw new DomainError("AUTH_REQUIRED");

    let payload: ReturnType<typeof verifyAccessToken>;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new DomainError(
        "AUTH_REQUIRED",
        undefined,
        "Invalid or expired access token",
      );
    }

    const user = await this.sessions.load(payload.sid, payload.sub);
    if (!user || user.sessionVersion !== payload.sv) {
      throw new DomainError("SESSION_INVALID");
    }
    req.user = user;
    requestContext.set({ memberId: user.id, clientKind: user.clientKind });
    void this.sessions.touch(user.id, user.talentId, user.clientKind);
    return true;
  }
}
