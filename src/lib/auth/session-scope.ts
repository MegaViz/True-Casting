/**
 * Distinguishes the member portal (talent / company) from the staff admin
 * panel so both surfaces can stay signed in at the same time in one browser
 * without overwriting each other's refresh cookies or cross-tab broadcasts.
 */
export type SessionScope = "member" | "staff";

function adminHostFromUrl(adminUrl: string | undefined): string | null {
  if (!adminUrl?.trim()) return null;
  try {
    return new URL(adminUrl.trim()).host.toLowerCase();
  } catch {
    return null;
  }
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function sessionScopeForLocation(
  pathname: string,
  host?: string,
  adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL,
): SessionScope {
  const adminHost = adminHostFromUrl(adminUrl);
  if (adminHost && host && host.toLowerCase() === adminHost) {
    return "staff";
  }
  const cleanPath = (pathname || "/").split(/[?#]/)[0] || "/";
  if (
    matchesPrefix(cleanPath, "/admin") ||
    matchesPrefix(cleanPath, "/auth/staff") ||
    matchesPrefix(cleanPath, "/super-admin") ||
    matchesPrefix(cleanPath, "/superadmin")
  ) {
    return "staff";
  }
  return "member";
}

export function currentSessionScope(): SessionScope {
  if (typeof window === "undefined") return "member";
  return sessionScopeForLocation(
    window.location.pathname,
    window.location.host,
  );
}
