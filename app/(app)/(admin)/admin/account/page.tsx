import { redirect } from "next/navigation";

/** Staff account settings moved to /admin/settings; keeps old links working. */
export default function StaffAccountRedirect() {
  redirect("/admin/settings/profile");
}
