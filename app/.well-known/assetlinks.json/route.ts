/**
 * Android App Links for the whole domain; the app's intent filters pick
 * /l/<slug>, /@handle and /c/<handle>. Values are filled in Phase 3
 * through ANDROID_APP_PACKAGE and ANDROID_CERT_SHA256 (comma-separated);
 * until then the statement list is empty.
 */
export const dynamic = "force-static";

export function GET() {
  const packageName = process.env.ANDROID_APP_PACKAGE?.trim();
  const fingerprints = (process.env.ANDROID_CERT_SHA256 ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const statements =
    packageName && fingerprints.length > 0
      ? [
          {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: {
              namespace: "android_app",
              package_name: packageName,
              sha256_cert_fingerprints: fingerprints,
            },
          },
        ]
      : [];
  return Response.json(statements, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
