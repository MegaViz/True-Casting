import { redirect } from "next/navigation";

export default function AccountSettingsRedirect() {
  redirect("/home/profile?tab=account");
}
