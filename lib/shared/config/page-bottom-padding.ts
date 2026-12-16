/**
 * Per-page bottom padding for the authenticated shell. The desktop and mobile
 * layouts (components/layout/desktop-layout.tsx, mobile-layout.tsx) resolve the
 * current route to a {@link PageBottomPadding} and apply `.desktop` /
 * `.mobile` respectively, so each device gets its own responsive value.
 */
export interface PageBottomPadding {
  /** Tailwind bottom-padding utility applied by the mobile layout. */
  mobile: string;
  /** Tailwind bottom-padding utility applied by the desktop layout. */
  desktop: string;
}

/** Fallback for any route not explicitly listed in PAGE_BOTTOM_PADDING. */
const DEFAULT_PAGE_BOTTOM_PADDING: PageBottomPadding = {
  mobile: "pb-24",
  desktop: "pb-9",
};

/**
 * Route → bottom padding overrides. Keys are paths without a leading slash
 * (for example "profile"); a `*` segment matches exactly one dynamic segment.
 * When several keys match, the one with the most literal segments wins.
 * Add an entry for a page that needs more room (for example a sticky footer).
 */
const PAGE_BOTTOM_PADDING: Record<string, PageBottomPadding> = {};

/** Resolves the bottom padding for a pathname, or the default when nothing matches. */
export function getPageBottomPadding(
  pathname: string | null | undefined,
): PageBottomPadding {
  if (!pathname) return DEFAULT_PAGE_BOTTOM_PADDING;

  const route = pathname.split(/[?#]/)[0].split("/").filter(Boolean);

  let best: { literals: number; value: PageBottomPadding } | null = null;

  for (const [key, value] of Object.entries(PAGE_BOTTOM_PADDING)) {
    const keySegs = key.split("/").filter(Boolean);
    if (keySegs.length !== route.length) continue;

    let literals = 0;
    let matches = true;
    for (let i = 0; i < keySegs.length; i++) {
      if (keySegs[i] === "*") continue;
      if (keySegs[i] !== route[i]) {
        matches = false;
        break;
      }
      literals++;
    }
    if (!matches) continue;

    if (!best || literals > best.literals) {
      best = { literals, value };
    }
  }

  return best?.value ?? DEFAULT_PAGE_BOTTOM_PADDING;
}
