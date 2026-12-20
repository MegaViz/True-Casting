"use client";

/**
 * Navigation and chrome for the app shell, supplied by each route group
 * (company portal, admin panel). Desktop and mobile sidebars and the header
 * read it from here, so the shell components stay surface-agnostic.
 */
import { createContext, type ReactNode, useContext } from "react";
import type { LucideIcon } from "@/components/ui/icons";
import type { PortalArea } from "@/services/notifications";

export interface ShellNavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  /** Count shown next to the label (unread, pending). */
  badge?: number;
  /** Match only this exact path (dashboards at the group root). */
  exact?: boolean;
}

export interface ShellNavGroup {
  label?: string;
  items: ShellNavItem[];
}

export interface ShellConfig {
  /** Label under the logo (e.g. "Company portal", "Admin"). */
  surfaceLabel: string;
  /** Optional workspace/company name shown beside the brand mark instead of the product wordmark. */
  brandTitle?: string | null;
  /** Optional secondary line under brandTitle (e.g. "Company admin"). */
  brandSubtitle?: string | null;
  groups: ShellNavGroup[];
  settingsHref: string;
  /** Label for the settings/account menu link (defaults to "Settings"). */
  settingsLabel?: string;
  /** Optional in-app support route shown inside the brand dropdown (and mobile resources). */
  supportHref?: string;
  /** Unread support thread count for the support menu item. */
  supportBadge?: number;
  /** Optional display name fallback/override (e.g. talent profile displayName). */
  profileName?: string | null;
  /** Whether the signed-in profile has an approved ID verification badge. */
  profileVerified?: boolean;
  /** Optional avatar image URL for the sidebar profile card. */
  avatarUrl?: string | null;
  /** Compact status badge placed next to the header breadcrumbs. */
  headerBadge?: ReactNode;
  /** Header controls placed before page actions (search, environment badge, language). */
  headerExtras?: ReactNode;
  /** Renders NotificationBell in the desktop sidebar header (and mobile top bar). */
  notificationArea?: PortalArea;
  /** Card above the account menu (hidden while the sidebar is collapsed). */
  sidebarFooter?: ReactNode;
  /** Banner rendered above page content (verification, maintenance). */
  banner?: ReactNode;
  onSignOut: () => unknown;
}

const ShellConfigContext = createContext<ShellConfig | null>(null);

export function ShellConfigProvider({
  value,
  children,
}: {
  value: ShellConfig;
  children: ReactNode;
}) {
  return (
    <ShellConfigContext.Provider value={value}>
      {children}
    </ShellConfigContext.Provider>
  );
}

export function useShellConfig(): ShellConfig {
  const value = useContext(ShellConfigContext);
  if (!value)
    throw new Error("useShellConfig must be used inside ShellConfigProvider");
  return value;
}

export function isNavActive(pathname: string, item: ShellNavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function resolveDisplayName(
  user: {
    firstName?: string | null;
    lastName?: string | null;
    name?: string | null;
    username?: string | null;
  } | null,
  profileName?: string | null,
): string {
  // The profile name wins: user.name/username can be a generated handle (tc_xxxx).
  const profile = profileName?.trim();
  if (profile || !user) return profile || "";
  const fullName = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
  return fullName || user.name?.trim() || user.username || "";
}
