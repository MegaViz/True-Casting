"use client";

import { DataSection } from "@/components/common/account-settings";
import { BlockedAccounts } from "@/components/common/blocked-accounts";
import { ChatBackupSection } from "@/components/common/chat-backup-section";

export default function PrivacySettingsPage() {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <DataSection />
      <div className="min-w-0 space-y-4">
        <ChatBackupSection />
        <BlockedAccounts />
      </div>
    </div>
  );
}
