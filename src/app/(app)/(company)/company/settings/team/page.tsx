"use client";

import { CompanyTeam } from "@/components/company/company-team";
import { useMe } from "@/services/account";

export default function TeamSettingsPage() {
  return <CompanyTeam owner={useMe().data?.companyRole !== "MEMBER"} />;
}
