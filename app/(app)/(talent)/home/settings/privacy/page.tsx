import { redirect } from "next/navigation";

export default function PrivacySettingsRedirect() {
  redirect("/home/profile?tab=privacy");
}
