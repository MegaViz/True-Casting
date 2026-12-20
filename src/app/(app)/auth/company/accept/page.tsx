import type { Metadata } from "next";
import { CompanyInviteForm } from "@/app/(app)/auth/company/accept/components/company-invite-form";

export const metadata: Metadata = {
  title: "Join a company workspace",
  referrer: "no-referrer",
};

export default async function CompanyInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return <CompanyInviteForm token={typeof token === "string" ? token : ""} />;
}
