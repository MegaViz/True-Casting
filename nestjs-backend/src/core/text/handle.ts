/**
 * Public profile handles (`/@handle` for talent, `/c/handle` for companies):
 * format, reserved words and name-based suggestions. Pure and unit tested;
 * the database (citext primary key on profile_handles) enforces uniqueness.
 * Keep RESERVED_HANDLES in sync with the backfill in the profile_handles migration.
 */

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;
/** Days between two self-service handle changes. */
export const HANDLE_CHANGE_DAYS = 30;

/** Lower-case letters, digits, `.` and `_`; starts and ends alphanumeric; no `..`/`__`/`._` runs. */
const HANDLE_RE = /^[a-z0-9](?:[a-z0-9]|[._](?![._])){1,28}[a-z0-9]$/;

/** Route segments of the web and mobile apps, plus brand and staff words. */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  "about",
  "account",
  "admin",
  "administrator",
  "api",
  "app",
  "apps",
  "auth",
  "billing",
  "blog",
  "brand",
  "brand_collabs",
  "c",
  "careers",
  "casting",
  "casting_calls",
  "chat",
  "community_guidelines",
  "company",
  "companies",
  "contact",
  "cookies",
  "dashboard",
  "download",
  "email",
  "faq",
  "features",
  "guardians",
  "help",
  "home",
  "l",
  "legal",
  "listing",
  "listings",
  "login",
  "logout",
  "manifest",
  "me",
  "member",
  "moderator",
  "news",
  "notifications",
  "null",
  "official",
  "onboarding",
  "press",
  "pricing",
  "privacy",
  "profile",
  "register",
  "robots",
  "root",
  "safety",
  "security",
  "settings",
  "signin",
  "sign_in",
  "signup",
  "sign_up",
  "sitemap",
  "staff",
  "static",
  "status",
  "support",
  "system",
  "talent",
  "team",
  "terms",
  "true_casting",
  "truecasting",
  "u",
  "undefined",
  "verified",
  "wallet",
  "well_known",
  "www",
]);

/** Words that would let a member pose as the platform or as verified. */
const IMPERSONATION = ["truecasting", "official", "verified"];

export type HandleProblem = "HANDLE_INVALID" | "HANDLE_RESERVED";

/** Lower-cases, trims and drops a leading `@`. */
export function normalizeHandle(input: string): string {
  return input.trim().replace(/^@/, "").toLowerCase();
}

/** Format and reserved-word check of a normalized handle; null when acceptable. */
export function handleProblem(handle: string): HandleProblem | null {
  if (!HANDLE_RE.test(handle)) return "HANDLE_INVALID";
  const squashed = handle.replace(/[._]/g, "");
  if (
    RESERVED_HANDLES.has(handle) ||
    RESERVED_HANDLES.has(handle.replace(/\./g, "_")) ||
    handle.startsWith("deleted_") ||
    IMPERSONATION.some((word) => squashed.includes(word))
  )
    return "HANDLE_RESERVED";
  return null;
}

/** Handle base from a display name: ASCII letters/digits joined by `_`, 3–26 chars (room for a suffix). */
export function handleBase(name: string, fallback: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .slice(0, HANDLE_MAX - 4)
    .replace(/^_+|_+$/g, "");
  return base.length >= HANDLE_MIN && !handleProblem(base) ? base : fallback;
}

/** Candidates in preference order: the base, then numbered and dotted variants. */
export function handleCandidates(base: string, count = 12): string[] {
  const out = [base];
  for (let n = 2; out.length < count; n += 1) out.push(`${base}${n}`);
  return out.filter((c) => !handleProblem(c));
}

/** Next allowed self-service change, or null when a change is allowed now. */
export function nextHandleChange(
  changedAt: Date | null,
  now = new Date(),
): Date | null {
  if (!changedAt) return null;
  const next = new Date(
    changedAt.getTime() + HANDLE_CHANGE_DAYS * 24 * 60 * 60 * 1000,
  );
  return next > now ? next : null;
}
