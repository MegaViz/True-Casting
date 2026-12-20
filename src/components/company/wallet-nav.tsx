"use client";

/** Sub-navigation between wallet, buying and orders. */
import { usePathname } from "next/navigation";
import { Coins, Receipt, Wallet } from "@/components/ui/icons";
import { TabLinkBar } from "@/components/ui/tab-bar";

const LINKS = [
  {
    href: "/company/wallet",
    label: "Wallet",
    icon: <Wallet className="h-4 w-4" aria-hidden />,
  },
  {
    href: "/company/wallet/buy",
    label: "Buy credits & plans",
    icon: <Coins className="h-4 w-4" aria-hidden />,
  },
  {
    href: "/company/wallet/orders",
    label: "Orders & invoices",
    icon: <Receipt className="h-4 w-4" aria-hidden />,
  },
];

export function WalletNav() {
  const pathname = usePathname();
  return (
    <TabLinkBar
      label="Wallet"
      className="flex-wrap overflow-visible max-sm:[&_a]:min-h-12 max-sm:[&_a]:px-2"
      items={LINKS}
      activeHref={pathname}
      variant="underline"
    />
  );
}
