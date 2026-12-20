"use client";

/**
 * Staff settings: personal sections for everyone, plus the platform settings
 * pages the signed-in staff member's permissions allow (rendered here, not in
 * the main admin sidebar; the route group keeps their /admin/x URLs).
 */
import { type ReactNode, useMemo } from "react";
import { useAdminPermissions } from "@/app/(app)/(admin)/admin/components/admin-context";
import { allowed } from "@/app/(app)/(admin)/admin/utils/permissions";
import {
  type SettingsGroup,
  type SettingsItem,
  SettingsLayout,
} from "@/components/layout/settings-layout";
import {
  Bell,
  IndianRupee,
  KeyRound,
  Library,
  Megaphone,
  ShieldAlert,
  SlidersHorizontal,
  User,
  UsersRound,
} from "@/components/ui/icons";
import type { Permission } from "@/lib/api/types";

const PERSONAL: SettingsItem[] = [
  {
    label: "Profile",
    href: "/admin/settings/profile",
    icon: User,
    description: "Your name as other staff see it.",
    keywords: "name email",
  },
  {
    label: "Security",
    href: "/admin/settings/security",
    icon: KeyRound,
    description: "Password, two-factor authentication and signed-in devices.",
    keywords: "2fa mfa password sessions devices sign out",
  },
  {
    label: "Notifications",
    href: "/admin/settings/notifications",
    icon: Bell,
    description: "Contact details and the email alerts you receive.",
    keywords: "email phone alerts contact",
  },
];

const PLATFORM: (SettingsItem & { permission: Permission })[] = [
  {
    label: "Admin team",
    href: "/admin/team",
    icon: UsersRound,
    permission: "team.manage",
    keywords: "staff roles invite",
  },
  {
    label: "Pricing & plans",
    href: "/admin/pricing",
    icon: IndianRupee,
    permission: "pricing.manage",
  },
  {
    label: "App controls",
    href: "/admin/app-config",
    icon: SlidersHorizontal,
    permission: "app_config.manage",
    keywords: "maintenance feature flags config",
  },
  {
    label: "Banners",
    href: "/admin/banners",
    icon: Megaphone,
    permission: "banners.manage",
  },
  {
    label: "Catalog & rates",
    href: "/admin/catalog",
    icon: Library,
    permission: "catalog.manage",
  },
  {
    label: "Offensive terms",
    href: "/admin/offensive-terms",
    icon: ShieldAlert,
    permission: "offensive_terms.manage",
    keywords: "moderation words",
  },
];

export default function AdminSettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { permissions } = useAdminPermissions();
  const groups = useMemo<SettingsGroup[]>(() => {
    const platform = allowed(PLATFORM, permissions).map(
      ({ permission: _p, ...item }) => ({ ...item, ownTitle: true }),
    );
    return [
      { label: "Personal", items: PERSONAL },
      ...(platform.length ? [{ label: "Platform", items: platform }] : []),
    ];
  }, [permissions]);

  return (
    <SettingsLayout groups={groups} backHref="/admin">
      {children}
    </SettingsLayout>
  );
}
