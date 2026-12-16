import type { AuthUser } from "../auth/auth-user";
import { clientIp, type HttpRequest } from "./http-adapter";

/** Who performed a staff action, for audit rows. */
export const auditActor = (user: AuthUser, req: HttpRequest) => ({
  user,
  ip: clientIp(req),
  userAgent: req.headers["user-agent"],
});
