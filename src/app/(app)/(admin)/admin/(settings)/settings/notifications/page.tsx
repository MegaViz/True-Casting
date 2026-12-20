"use client";

import {
  StaffAlerts,
  StaffContact,
} from "@/app/(app)/(admin)/admin/(settings)/settings/notifications/components/staff-settings";

export default function StaffNotificationsPage() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <StaffContact />
      <StaffAlerts />
    </div>
  );
}
