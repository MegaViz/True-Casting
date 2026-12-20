import { redirect } from "next/navigation";

export default function SecuritySettingsRedirect() {
  redirect("/home/profile?tab=security");
}
