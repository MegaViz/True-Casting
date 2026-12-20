"use client";

import { CompanyTeam } from "@/app/(app)/(company)/company/settings/team/components/company-team";
import { useMe } from "@/services/account";

export default function TeamSettingsPage() {
  return <CompanyTeam owner={useMe().data?.companyRole !== "MEMBER"} />;
}
