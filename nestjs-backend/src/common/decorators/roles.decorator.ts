import { SetMetadata } from "@nestjs/common";
import type { MemberRole } from "@prisma/client";

/** Restricts a route to the listed roles (enforced by RolesGuard). */
export const ROLES_KEY = "roles";
export const Roles = (...roles: MemberRole[]) => SetMetadata(ROLES_KEY, roles);
