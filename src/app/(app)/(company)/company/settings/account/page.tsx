"use client";

import {
  AccountSection,
  NotificationSection,
} from "@/components/common/account-settings";

export default function AccountSettingsPage() {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <AccountSection />
      <NotificationSection />
    </div>
  );
}
