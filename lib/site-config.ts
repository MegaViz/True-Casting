/** Public origin for canonical URLs, social cards, sitemaps and structured data. */
export function getSiteUrl(): string | undefined {
  const configured = process.env.NEXT_PUBLIC_FRONTEND_URL?.trim();
  return configured ? new URL(configured).origin : undefined;
}

export function getRequiredSiteUrl(): string {
  return getSiteUrl() ?? "http://localhost:3000";
}
