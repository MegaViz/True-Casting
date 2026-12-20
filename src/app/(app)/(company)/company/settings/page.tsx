import type { Route } from "next";
import { redirect } from "next/navigation";

const SECTIONS = ["company", "team", "account", "security", "privacy"];

/** Old ?tab= links map onto the per-section routes. */
export default async function SettingsIndex({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  redirect(
    `/company/settings/${tab && SECTIONS.includes(tab) ? tab : "account"}` as Route,
  );
}
