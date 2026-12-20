"use client";

import {
  StaffDevicesSection,
  StaffPasswordSection,
} from "@/app/(app)/(admin)/admin/(settings)/settings/components/staff-account";
import { SecuritySettings } from "@/components/common/security-settings";

export default function StaffSecurityPage() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <StaffPasswordSection />
        <SecuritySettings title="Two-factor authentication" mfaOnly />
      </div>
      <StaffDevicesSection />
    </div>
  );
}
