import { redirect } from "next/navigation";

export default function SettingsIndexRedirect() {
  redirect("/home/profile?tab=account");
}
