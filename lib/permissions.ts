/**
 * Client-side access helpers for UI gating only. The API is the enforcement
 * point (`@Roles` / `@Permission` in nestjs-backend); the admin UI reads the
 * caller's permissions from `GET /admin/me/permissions` and hides the rest.
 */
import type { Permission } from "@/lib/api/types";

/** True when every required permission is granted. */
export function can(
  granted: readonly Permission[] | undefined,
  ...required: Permission[]
): boolean {
  if (!granted) return false;
  return required.every((permission) => granted.includes(permission));
}

/** Filters nav items (or any entries) by their required permission. */
export function allowed<T extends { permission?: Permission }>(
  entries: readonly T[],
  granted: readonly Permission[] | undefined,
): T[] {
  return entries.filter(
    (entry) => !entry.permission || can(granted, entry.permission),
  );
}
