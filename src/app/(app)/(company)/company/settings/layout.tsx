"use client";

/** Company settings sidebar; billing and the company profile are for company admins only. */
import { type ReactNode, useMemo } from "react";
import {
  type SettingsGroup,
  SettingsLayout,
} from "@/components/settings/settings-layout";
import {
  Bell,
  Building2,
  HelpCircle,
  KeyRound,
  Shield,
  Users,
  Wallet,
} from "@/components/ui/icons";
import { useMe } from "@/lib/api/account";

export default function CompanySettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const owner = useMe().data?.companyRole !== "MEMBER";

  const groups = useMemo<SettingsGroup[]>(
    () => [
      {
        label: "Personal",
        items: [
          {
            label: "Account",
            href: "/company/settings/account",
            icon: Bell,
            description: "Your name, language and notification channels.",
            keywords: "email phone language notifications alerts",
          },
          {
            label: "Security",
            href: "/company/settings/security",
            icon: KeyRound,
            description:
              "Password, two-factor authentication and signed-in devices.",
            keywords: "2fa mfa password sessions devices",
          },
        ],
      },
      {
        label: "Business",
        items: [
          ...(owner
            ? [
                {
                  label: "Company profile",
                  href: "/company/settings/company",
                  icon: Building2,
                  description:
                    "Brand profile, GST billing details, public page and verification.",
                  keywords: "gst logo address handle verification rep id",
                },
                {
                  label: "Billing details",
                  href: "/company/settings/billing",
                  icon: Wallet,
                  description:
                    "GSTIN, billing state and registered invoice address.",
                  keywords: "gstin billing state address invoice tax",
                },
              ]
            : []),
          {
            label: "Team & seats",
            href: "/company/settings/team",
            icon: Users,
            description: "Workspace members and invitations.",
            keywords: "members invite seats",
          },
          ...(owner
            ? [
                {
                  label: "Billing",
                  href: "/company/wallet",
                  icon: Wallet,
                  keywords: "wallet credits invoices payments",
                  external: true,
                },
              ]
            : []),
        ],
      },
      {
        label: "Privacy",
        items: [
          {
            label: "Privacy & data",
            href: "/company/settings/privacy",
            icon: Shield,
            description: "Chat backup, blocked accounts and your data.",
            keywords: "block backup export delete account",
          },
        ],
      },
      {
        label: "Help",
        items: [
          {
            label: "Support",
            href: "/company/support",
            icon: HelpCircle,
            external: true,
          },
        ],
      },
    ],
    [owner],
  );

  return (
    <SettingsLayout groups={groups} backHref="/company">
      {children}
    </SettingsLayout>
  );
}
