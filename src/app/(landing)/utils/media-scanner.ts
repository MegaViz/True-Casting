/**
 * Server-only scanner for public/images/landing/.
 * Checks if the user has supplied an image for each LANDING_MEDIA entry
 * (supporting .webp, .avif, .png, .jpg, .jpeg, .svg and optional -dark variants).
 */
import fs from "node:fs";
import path from "node:path";
import {
  LANDING_MEDIA,
  type LandingMediaId,
  type LandingMediaSpec,
} from "@/app/(landing)/utils/media";

export interface ResolvedMediaAsset {
  src: string;
  darkSrc?: string;
}

export type ResolvedMediaMap = Partial<
  Record<LandingMediaId, ResolvedMediaAsset>
>;

const CANDIDATE_EXTS = [".webp", ".avif", ".png", ".jpg", ".jpeg", ".svg"];

function findMediaFile(
  publicDir: string,
  id: LandingMediaId,
  spec: LandingMediaSpec,
): string | undefined {
  const folder = path.join(publicDir, "images", "landing", spec.page);
  const stems = [spec.slug, id, id.toLowerCase()];

  for (const ext of CANDIDATE_EXTS) {
    for (const stem of stems) {
      if (fs.existsSync(path.join(folder, `${stem}${ext}`))) {
        return `/images/landing/${spec.page}/${stem}${ext}`;
      }
    }
  }
  return undefined;
}

export function scanLandingMedia(): ResolvedMediaMap {
  const publicDir = path.join(process.cwd(), "public");
  const resolved: ResolvedMediaMap = {};

  for (const [id, spec] of Object.entries(LANDING_MEDIA) as [
    LandingMediaId,
    LandingMediaSpec,
  ][]) {
    const src = findMediaFile(publicDir, id, spec);
    if (!src) continue;

    const darkSrc = `/images/landing/${spec.page}/${spec.slug}-dark${path.extname(src)}`;
    resolved[id] = fs.existsSync(path.join(publicDir, darkSrc))
      ? { src, darkSrc }
      : { src };
  }

  return resolved;
}
