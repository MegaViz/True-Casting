import { redirect } from "next/navigation";

export default async function ProfileSettingsRedirect({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const { section } = await searchParams;
  redirect(
    section
      ? `/home/profile?section=${encodeURIComponent(section)}`
      : "/home/profile",
  );
}
