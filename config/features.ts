/**
 * Frontend feature flags for optional integrations.
 *
 * Values come from NEXT_PUBLIC_FEATURE_* env vars (inlined at build time) and
 * default to the kit's current behaviour (on). Keep them in step with the
 * backend's own env flags.
 *
 * Next.js only inlines `process.env.NEXT_PUBLIC_*` when written out literally,
 * so each flag reads its variable explicitly.
 */

function flag(raw: string | undefined, defaultValue: boolean): boolean {
  const value = raw?.trim().toLowerCase();
  if (value === undefined || value === "") return defaultValue;
  return value === "true" || value === "1" || value === "on" || value === "yes";
}

export const features = {
  /** Home page shows the marketing landing page (off → redirect to sign-in). */
  marketingSite: flag(process.env.NEXT_PUBLIC_FEATURE_MARKETING_SITE, true),
  /** Company web dashboard access (Phase 2; gates the web-access note on /companies). */
  companyWebAccess: flag(
    process.env.NEXT_PUBLIC_FEATURE_COMPANY_WEB_ACCESS,
    false,
  ),
  /** Public "Coming later" roadmap block on /features (hidden until client sign-off). */
  publicRoadmap: flag(process.env.NEXT_PUBLIC_FEATURE_PUBLIC_ROADMAP, false),
} as const;
