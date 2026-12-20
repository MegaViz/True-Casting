"use client";

/**
 * A listing rendered the way talent see it in the app (company preview and
 * admin review both use this).
 */
import { Section } from "@/components/common/page-parts";
import { MediaGallery } from "@/components/ui/media-viewer";
import { Pill, StatusBadge } from "@/components/ui/status-badge";
import { type Listing, PROJECT_TYPES } from "@/lib/api/types";
import { followerRange } from "@/lib/follower-range";
import { formatDate, formatPaise, formatRange, humanize } from "@/lib/format";
import { catalogLookups, useCatalog } from "@/services/catalog";

export function ListingView({ listing }: { listing: Listing }) {
  const catalog = useCatalog();
  const look = catalogLookups(catalog.data);
  const comp = listing.compensation;
  const disclosure = (code: string) =>
    catalog.data?.disclosures.find((d) => d.code === code)?.text;

  return (
    <div className="space-y-4">
      <Section>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="brand">
              {listing.type === "COLLAB" ? "Brand Collab" : "Casting Call"}
            </Pill>
            <StatusBadge status={listing.status} />
            {listing.featured.isFeatured && (
              <Pill tone="warning">Featured</Pill>
            )}
            {listing.boosted?.isBoosted && (
              <Pill tone="warning">Top of search</Pill>
            )}
            {listing.projectType && (
              <Pill tone="info">
                {PROJECT_TYPES.find((t) => t.value === listing.projectType)
                  ?.label ?? listing.projectType}
              </Pill>
            )}
            {listing.hasChildRoles && <Pill tone="info">Child roles</Pill>}
          </div>
          <h2 className="font-display text-xl font-semibold">
            {listing.title || "Untitled"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {listing.company.name}
            {listing.company.verified && " · Verified company"}
            {listing.company.clientBadge && " · Verified Client"}
          </p>
          <p className="whitespace-pre-line text-sm">{listing.description}</p>
          <div className="flex flex-wrap gap-1.5">
            {listing.categoryCodes.map((code) => (
              <Pill key={code}>{look.category(code)}</Pill>
            ))}
            {listing.languageCodes.map((code) => (
              <Pill key={code} tone="info">
                {look.language(code)}
              </Pill>
            ))}
          </div>
          <dl className="grid gap-3 rounded-lg border border-border/70 bg-surface-raised/40 p-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">
                Where
              </dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {listing.isRemote
                  ? "Remote"
                  : listing.cityIds
                      .map((cityId) => look.city(cityId))
                      .join(", ") || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">
                Apply by
              </dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {formatDate(listing.applyBy)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">
                {listing.type === "CASTING" ? "Shoot" : "Campaign"}
              </dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {listing.shoot.start
                  ? `${formatDate(listing.shoot.start)} – ${formatDate(listing.shoot.end)}`
                  : "—"}
                {listing.shoot.location ? ` · ${listing.shoot.location}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-muted-foreground">
                Compensation
              </dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {humanize(comp.type)}
                {comp.type === "PAID" &&
                  listing.type === "COLLAB" &&
                  ` · ${formatRange(comp.budgetMinPaise, comp.budgetMaxPaise)}`}
                {comp.type === "BARTER" &&
                  ` · ${comp.barterDetails ?? ""} (${formatPaise(comp.barterValuePaise)})`}
                {comp.type === "REIMBURSEMENT" &&
                  ` · up to ${formatPaise(comp.reimbursementCapPaise)}`}
              </dd>
            </div>
            {listing.type === "COLLAB" && (
              <div>
                <dt className="text-[11px] font-medium text-muted-foreground">
                  Platforms
                </dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {listing.platforms.map(humanize).join(", ") || "—"}
                </dd>
              </div>
            )}
            {listing.type === "COLLAB" &&
              (listing.requirements.followerMin !== null ||
                listing.requirements.followerMax != null) && (
                <div>
                  <dt className="text-[11px] font-medium text-muted-foreground">
                    Followers
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {followerRange(
                      listing.requirements.followerMin,
                      listing.requirements.followerMax,
                    )}
                  </dd>
                </div>
              )}
          </dl>
          {comp.type === "AFFILIATE" && comp.affiliateTerms && (
            <p className="text-sm">
              <span className="font-medium">Affiliate terms:</span>{" "}
              {comp.affiliateTerms}
            </p>
          )}
        </div>
      </Section>

      {(listing.type === "COLLAB" && listing.deliverables.length > 0) ||
      listing.disclosures.adDisclosureRequired ||
      listing.type === "CASTING" ||
      listing.disclosures.contentDisclosure ||
      listing.hasChildRoles ? (
        <div className="grid gap-4 md:grid-cols-2">
          {listing.type === "COLLAB" && listing.deliverables.length > 0 && (
            <Section title="Deliverables">
              <ul className="space-y-1.5 text-sm">
                {listing.deliverables.map((item, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: display only
                  <li key={index}>
                    <span className="font-medium">
                      {item.count} × {humanize(item.kind)}
                    </span>
                    {item.notes ? (
                      <span className="text-muted-foreground">
                        {" "}
                        — {item.notes}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section
            title="Disclosures"
            className={
              listing.type === "CASTING" || listing.deliverables.length === 0
                ? "md:col-span-2"
                : undefined
            }
          >
            <div className="space-y-2 text-sm">
              {listing.disclosures.adText && (
                <p className="font-medium">{listing.disclosures.adText}</p>
              )}
              {listing.disclosures.adDisclosureRequired && (
                <p>
                  {disclosure("ASCI_AD") ??
                    "Sponsored content must carry an #ad label (ASCI)."}
                </p>
              )}
              {listing.type === "CASTING" && (
                <p>
                  <span className="font-medium">Scenes:</span>{" "}
                  {listing.disclosures.sceneCodes.length > 0
                    ? listing.disclosures.sceneCodes
                        .map((code) => look.scene(code))
                        .join(", ")
                    : "None declared"}
                </p>
              )}
              {listing.disclosures.contentDisclosure && (
                <p className="whitespace-pre-line">
                  {listing.disclosures.contentDisclosure}
                </p>
              )}
              {listing.hasChildRoles && (
                <p>
                  {disclosure("GUARDIAN_NOTICE") ??
                    "A parent or guardian must be present on set for child roles."}
                </p>
              )}
            </div>
          </Section>
        </div>
      ) : null}

      {listing.type === "CASTING" && (
        <Section title={`Roles (${listing.roles.length})`}>
          <ul className="grid gap-3 md:grid-cols-2">
            {listing.roles.map((role) => (
              <li
                key={role.id}
                className="space-y-1.5 rounded-lg border border-border/80 bg-surface-raised/40 p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{role.title}</span>
                  {role.isChildRole && <Pill tone="info">Child role</Pill>}
                  {role.auditionRequired && (
                    <Pill tone="warning">Audition</Pill>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {[
                    role.gender ? humanize(role.gender) : "Any gender",
                    role.ageMin || role.ageMax
                      ? `Age ${role.ageMin ?? "?"}–${role.ageMax ?? "?"}`
                      : null,
                    role.payPaise !== null
                      ? `${formatPaise(role.payPaise)} per ${role.payUnit === "PROJECT" ? "project" : "day"}`
                      : null,
                    `${role.openings} opening${role.openings === 1 ? "" : "s"}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {role.description && (
                  <p className="text-sm">{role.description}</p>
                )}
                {role.auditionInstructions && (
                  <p className="text-xs">
                    <span className="font-medium">Audition:</span>{" "}
                    {role.auditionInstructions}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {listing.referenceMedia.length > 0 && (
        <Section title="Reference media">
          <MediaGallery items={listing.referenceMedia} />
        </Section>
      )}
    </div>
  );
}
