import { createSpotlightOgImage, ogSize } from "@/app/(landing)/utils/og-image";
import { project } from "@/config/project";
import { isHandleShaped, normalizeHandle } from "@/lib/profile-urls";
import { getPublicProfile } from "@/lib/server/public-api";

export const size = ogSize;
export const contentType = "image/png";
export const revalidate = 600;

export default async function OpenGraphImage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const handle = normalizeHandle((await params).handle);
  const result = isHandleShaped(handle) ? await getPublicProfile(handle) : null;
  const profile = result && "data" in result ? result.data : null;
  const company =
    profile?.status === "live" && profile.type === "company"
      ? profile.company
      : null;
  return createSpotlightOgImage({
    eyebrow: company?.verified ? "Verified company" : "Company",
    title: (company?.name ?? `On ${project.name}`).slice(0, 90),
  });
}
