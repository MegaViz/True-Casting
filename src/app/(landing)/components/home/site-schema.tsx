import { JsonLd } from "@/app/(landing)/components/seo/json-ld";
import { project } from "@/config/project";
import { getRequiredSiteUrl } from "@/lib/site-config";

/**
 * Site-wide JSON-LD built from config/project.ts (§12.2).
 * Includes Organization (with logo + sameAs), WebSite, and MobileApplication once store links exist.
 */
export function SiteSchema() {
  const baseUrl = getRequiredSiteUrl();
  const sameAs = [
    project.social.twitter,
    project.social.linkedin,
    project.social.instagram,
    project.social.youtube,
    project.social.github,
  ].filter(Boolean);

  const hasAppStores = Boolean(project.apps.appStore || project.apps.playStore);

  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            "@id": `${baseUrl}/#organization`,
            name: project.legalName,
            url: `${baseUrl}/`,
            email: project.supportEmail,
            description: project.description,
            areaServed: "Hyderabad, India",
            logo: `${baseUrl}${project.logos.icon512}`,
            ...(sameAs.length > 0 ? { sameAs } : {}),
          },
          {
            "@type": "WebSite",
            "@id": `${baseUrl}/#website`,
            url: `${baseUrl}/`,
            name: project.name,
            description: project.tagline,
            publisher: { "@id": `${baseUrl}/#organization` },
            inLanguage: "en-IN",
          },
          ...(hasAppStores
            ? [
                {
                  "@type": "MobileApplication",
                  "@id": `${baseUrl}/#mobile-app`,
                  name: project.name,
                  applicationCategory: "EntertainmentApplication",
                  operatingSystem: "Android, iOS",
                  url: `${baseUrl}/download`,
                  description: project.description,
                  author: { "@id": `${baseUrl}/#organization` },
                  publisher: { "@id": `${baseUrl}/#organization` },
                },
              ]
            : []),
        ],
      }}
    />
  );
}
