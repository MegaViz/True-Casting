/**
 * iOS Universal Links for /l/<slug> share pages and /@handle, /c/<handle> profiles. Filled in Phase 3 through
 * APPLE_TEAM_ID and IOS_BUNDLE_ID; until then no app is associated.
 */
export const dynamic = "force-static";

export function GET() {
  const teamId = process.env.APPLE_TEAM_ID?.trim();
  const bundleId = process.env.IOS_BUNDLE_ID?.trim();
  const details =
    teamId && bundleId
      ? [
          {
            appIDs: [`${teamId}.${bundleId}`],
            components: [{ "/": "/l/*" }, { "/": "/@*" }, { "/": "/c/*" }],
          },
        ]
      : [];
  return Response.json(
    { applinks: { details } },
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
