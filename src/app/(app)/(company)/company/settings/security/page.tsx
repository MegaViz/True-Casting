"use client";

import { SessionsSection } from "@/components/shared/account-settings";
import { SecuritySettings } from "@/components/shared/security-settings";

export default function SecuritySettingsPage() {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <SecuritySettings />
      <SessionsSection />
    </div>
  );
}
