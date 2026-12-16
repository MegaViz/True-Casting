/**
 * Staff permissions (docs/BACKEND_ARCHITECTURE.md §4.5). Staff roles grant
 * admin panel *sections*; each section maps to the permissions below. Admin
 * members (Super Admin) hold every permission. A Support member without a
 * staff role keeps the original static set. The admin UI reads
 * GET /admin/me/permissions to hide what a role cannot do.
 */
import type { MemberRole } from "@prisma/client";

const STAFF: MemberRole[] = ["Admin", "Support"];
const ADMIN: MemberRole[] = ["Admin"];

export const PERMISSIONS = {
  "dashboard.read": STAFF,
  "verifications.review": STAFF,
  "documents.view": STAFF,
  "listings.moderate": STAFF,
  "listings.feature": ADMIN,
  "reports.resolve": STAFF,
  "reports.context.read": STAFF,
  "users.read": STAFF,
  "users.moderate": STAFF,
  "support.manage": STAFF,
  "payments.manage": ADMIN,
  "pricing.manage": ADMIN,
  "banners.manage": ADMIN,
  "catalog.manage": ADMIN,
  "offensive_terms.manage": STAFF,
  "app_config.manage": ADMIN,
  "analytics.read": ADMIN,
  "team.manage": ADMIN,
  "audit.read": ADMIN,
  "queues.read": STAFF,
  "queues.manage": ADMIN,
} as const satisfies Record<string, MemberRole[]>;

export type Permission = keyof typeof PERMISSIONS;

/** Admin panel sections a staff role can be given (Figma: Roles & permissions). */
export const SECTION_PERMISSIONS = {
  dashboard: ["dashboard.read"],
  verifications: ["verifications.review", "documents.view"],
  listings: ["listings.moderate"],
  reports: [
    "reports.resolve",
    "reports.context.read",
    "offensive_terms.manage",
  ],
  users: ["users.read", "users.moderate"],
  support: ["support.manage"],
  payments: ["payments.manage"],
  pricing: ["pricing.manage"],
  analytics: ["analytics.read"],
  team: ["team.manage"],
  settings: [],
} as const satisfies Record<string, Permission[]>;

export type Section = keyof typeof SECTION_PERMISSIONS;
export const SECTIONS = Object.keys(SECTION_PERMISSIONS) as Section[];

export const isSection = (value: string): value is Section =>
  (SECTIONS as string[]).includes(value);

const ALL = Object.keys(PERMISSIONS) as Permission[];

/** Never delegated through a staff role's sections: holding it lets a member create Admins. */
const ADMIN_ROLE_ONLY: ReadonlySet<Permission> = new Set(["team.manage"]);

/** Permissions granted by a list of sections. */
export const permissionsForSections = (
  sections: readonly string[],
): Permission[] => {
  const out = new Set<Permission>();
  for (const section of sections) {
    if (!isSection(section)) continue;
    for (const p of SECTION_PERMISSIONS[section])
      if (!ADMIN_ROLE_ONLY.has(p)) out.add(p);
  }
  return [...out];
};

/** Permissions for a member snapshot: Admin all, a staff role by its sections, else the static map. */
export const resolvePermissions = (
  role: MemberRole,
  sections: readonly string[] | null,
): Permission[] => {
  if (role === "Admin") return ALL;
  if (role === "member") return [];
  if (sections) return permissionsForSections(sections);
  return ALL.filter((p) =>
    (PERMISSIONS[p] as readonly MemberRole[]).includes(role),
  );
};

/** Sections a permission set opens (Settings is open to every staff member). */
export const sectionsOf = (permissions: readonly string[]): Section[] =>
  SECTIONS.filter((section) =>
    (SECTION_PERMISSIONS[section] as readonly Permission[]).every((p) =>
      permissions.includes(p),
    ),
  );

export const hasPermission = (
  user: { role: MemberRole; permissions: readonly string[] },
  permission: Permission,
): boolean =>
  user.role === "Admin" ? true : user.permissions.includes(permission);
