/**
 * Reference data (catalog, disclosure texts v1, pricing defaults). Idempotent
 * upserts: safe to run on every deploy. Telugu/Hindi labels are supplied by
 * the client's translators; English is the fallback until then.
 * Disclosure copy here is a working draft to be replaced by the client's
 * legal text (publish a new version through the admin API).
 */
import type { PrismaClient } from "@prisma/client";
import { PRICING_DEFAULTS } from "../modules/catalog/pricing.service";
import { buildAllIndiaCities, type CitySeedEntry } from "./india-districts";

const en = (label: string) => ({ en: label });

export const TALENT_CATEGORIES: [
  string,
  string,
  "CREATOR" | "CASTING" | "BOTH",
][] = [
  ["INFLUENCER", "Influencer / Creator", "CREATOR"],
  ["ACTOR", "Actor", "CASTING"],
  ["MODEL", "Model", "BOTH"],
  ["DANCER", "Dancer", "CASTING"],
  ["ANCHOR", "Anchor / Host", "BOTH"],
  ["VOICE", "Voice artist", "CASTING"],
  ["DIRECTOR", "Director", "CASTING"],
  ["MUSICIAN", "Musician / Singer", "BOTH"],
  ["DOP", "Cinematographer (DOP)", "CASTING"],
  ["EDITOR", "Editor", "CASTING"],
  ["MAKEUP", "Makeup artist", "CASTING"],
  ["CREW", "Crew", "CASTING"],
];

export const COMPANY_CATEGORIES: [string, string][] = [
  ["D2C_BRAND", "Brand"],
  ["AD_AGENCY", "Agency"],
  ["PRODUCTION_HOUSE", "Production house"],
  ["CASTING_AGENCY", "Casting director"],
];

const INTERESTS = [
  "FASHION",
  "BEAUTY",
  "FOOD",
  "TRAVEL",
  "FITNESS",
  "TECH",
  "GAMING",
  "COMEDY",
  "MUSIC",
  "DANCE",
  "EDUCATION",
  "FINANCE",
  "PARENTING",
  "LIFESTYLE",
  "SPORTS",
  "CINEMA",
];
/** What talent is open to. Not part of INTERESTS, because NICHES is built from it. */
const OPPORTUNITY_INTERESTS: [string, string][] = [
  ["PAID_COLLABS", "Paid Brand Collabs"],
  ["BARTER_DEALS", "Barter Deals"],
  ["FEATURE_FILMS", "Feature Films"],
  ["WEB_SERIES_OTT", "Web Series / OTT"],
  ["AD_COMMERCIALS", "Ad Commercials"],
  ["MODELING", "Modeling"],
  ["MUSIC_VIDEOS", "Music videos"],
  ["VOICE_OVER", "Voice-Over"],
  ["TECHNICAL_CREW", "Technical Crew"],
  ["SHORT_FILMS", "Short films"],
];
const NICHES = [
  ...INTERESTS,
  "AUTOMOBILE",
  "DEVOTIONAL",
  "AGRICULTURE",
  "REGIONAL_CULTURE",
];
const LANGUAGES: [string, string][] = [
  ["hi", "Hindi"],
  ["te", "Telugu"],
  ["ta", "Tamil"],
  ["en", "English"],
  ["kn", "Kannada"],
  ["ml", "Malayalam"],
  ["mr", "Marathi"],
  ["bn", "Bengali"],
  ["ur", "Urdu"],
];
/** Telangana (36) and Andhra Pradesh (37) major cities first, then all Indian states/UTs and their districts. */
export const CITIES: CitySeedEntry[] = buildAllIndiaCities();
const SCENE_COMFORT: [string, string][] = [
  ["KISSING", "Kissing scenes"],
  ["INTIMATE_SCENES", "Intimate scenes (non-explicit)"],
  ["SKIN_SHOW", "Revealing costumes"],
  ["SWIMWEAR", "Swimwear"],
  ["SMOKING_ON_SCREEN", "Smoking on screen"],
  ["DRINKING_ON_SCREEN", "Drinking on screen"],
  ["STUNTS", "Stunts / action"],
  ["VIOLENCE", "Violent scenes"],
];
const BODY_TYPES: [string, string][] = [
  ["SLIM", "Slim"],
  ["ATHLETIC", "Athletic"],
  ["AVERAGE", "Average"],
  ["CURVY", "Curvy"],
  ["MUSCULAR", "Muscular"],
  ["PLUS_SIZE", "Plus size"],
];
const DISCLOSURES: [string, string][] = [
  [
    "ASCI_AD",
    "Paid, gifted or affiliate collaborations must be clearly labelled (for example #ad or #collab) at the start of the post, as the ASCI guidelines for influencer advertising require.",
  ],
  [
    "SCENE_DISCLOSURE",
    "This casting call lists the kinds of scenes involved. Apply only if you are comfortable with them; you can withdraw at any time before selection.",
  ],
  [
    "GUARDIAN_NOTICE",
    "A parent or legal guardian must accompany the child on set at all times, and working hours must follow the applicable child-artist rules.",
  ],
  ["TERMS", "Terms of service, version 1."],
  ["PRIVACY", "Privacy policy, version 1."],
  [
    "GUARDIAN_CONSENT",
    "I am the parent or legal guardian of this child and consent to their profile, applications and communications being managed through my account.",
  ],
];

const PRICING_ROWS: Record<string, number | string> = {
  unlock_cost: PRICING_DEFAULTS.unlockCost,
  outreach_cost_low: PRICING_DEFAULTS.outreachCostLow,
  outreach_cost_high: PRICING_DEFAULTS.outreachCostHigh,
  outreach_follower_threshold: PRICING_DEFAULTS.outreachFollowerThreshold,
  refund_window_hours: PRICING_DEFAULTS.refundWindowHours,
  signup_free_credits: PRICING_DEFAULTS.signupFreeCredits,
  featured_price_paise_per_day: PRICING_DEFAULTS.featuredPricePaisePerDay,
  gst_rate_bps: PRICING_DEFAULTS.gstRateBps,
  seller_state_code: PRICING_DEFAULTS.sellerStateCode,
  max_featured_days: PRICING_DEFAULTS.maxFeaturedDays,
};

const titleCase = (code: string) =>
  code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, " ");

/** Read-only fallback catalog when database reference tables have not been seeded yet. */
export function referenceFallbackCatalog() {
  const categories = [
    ...TALENT_CATEGORIES.map(([code, label, track]) => ({
      code,
      kind: "TALENT" as const,
      track,
      label,
    })),
    ...COMPANY_CATEGORIES.map(([code, label]) => ({
      code,
      kind: "COMPANY" as const,
      track: "BOTH",
      label,
    })),
  ];
  const interests = [
    ...OPPORTUNITY_INTERESTS.map(([code, label]) => ({ code, label })),
    ...INTERESTS.map((code) => ({ code, label: titleCase(code) })),
  ];
  const niches = NICHES.map((code) => ({ code, label: titleCase(code) }));
  const languages = LANGUAGES.map(([code, label]) => ({ code, label }));
  const cities = CITIES.map(([label, state, stateCode], index) => ({
    id: index + 1,
    label,
    state,
    stateCode,
  }));
  const sceneComfortOptions = SCENE_COMFORT.map(([code, label]) => ({
    code,
    label,
  }));
  const bodyTypes = BODY_TYPES.map(([code, label]) => ({ code, label }));
  const disclosures = DISCLOSURES.map(([code, text]) => ({
    code,
    version: 1,
    text,
  }));
  return {
    categories,
    interests,
    niches,
    languages,
    cities,
    sceneComfortOptions,
    bodyTypes,
    disclosures,
  };
}

export async function seedReferenceData(
  db: PrismaClient,
  supportEmail: string,
): Promise<void> {
  for (const [index, [code, label, track]] of TALENT_CATEGORIES.entries()) {
    await db.category.upsert({
      where: { code },
      create: { code, kind: "TALENT", track, labels: en(label), sort: index },
      update: { kind: "TALENT", track },
    });
  }
  for (const [index, [code, label]] of COMPANY_CATEGORIES.entries()) {
    await db.category.upsert({
      where: { code },
      create: { code, kind: "COMPANY", labels: en(label), sort: index },
      update: { kind: "COMPANY" },
    });
  }
  for (const [index, code] of INTERESTS.entries()) {
    await db.interest.upsert({
      where: { code },
      create: { code, labels: en(titleCase(code)), sort: index },
      update: {},
    });
  }
  for (const [index, [code, label]] of OPPORTUNITY_INTERESTS.entries()) {
    await db.interest.upsert({
      where: { code },
      create: {
        code,
        labels: en(label),
        sort: index - OPPORTUNITY_INTERESTS.length,
      },
      update: {},
    });
  }
  for (const [index, code] of NICHES.entries()) {
    await db.niche.upsert({
      where: { code },
      create: { code, labels: en(titleCase(code)), sort: index },
      update: {},
    });
  }
  for (const [index, [code, label]] of LANGUAGES.entries()) {
    await db.language.upsert({
      where: { code },
      create: { code, labels: en(label), sort: index },
      update: { sort: index },
    });
  }
  const existingCities = await db.city.findMany({
    select: { stateCode: true, labels: true },
  });
  const seenCities = new Set(
    existingCities.map((c) => {
      const enLabel =
        typeof c.labels === "object" && c.labels && "en" in c.labels
          ? String((c.labels as { en?: unknown }).en ?? "")
          : "";
      return `${c.stateCode}::${enLabel.toLowerCase()}`;
    }),
  );
  const missingCities = CITIES.flatMap(
    ([name, state, stateCode, lat, lng], index) => {
      const key = `${stateCode}::${name.toLowerCase()}`;
      if (seenCities.has(key)) return [];
      seenCities.add(key);
      return [
        {
          labels: en(name),
          state,
          stateCode,
          lat: lat ?? null,
          lng: lng ?? null,
          sort: index,
        },
      ];
    },
  );
  if (missingCities.length > 0) {
    await db.city.createMany({ data: missingCities });
  }
  for (const [index, [code, label]] of SCENE_COMFORT.entries()) {
    await db.sceneComfortOption.upsert({
      where: { code },
      create: { code, labels: en(label), sort: index },
      update: {},
    });
  }
  for (const [index, [code, label]] of BODY_TYPES.entries()) {
    await db.bodyType.upsert({
      where: { code },
      create: { code, labels: en(label), sort: index },
      update: {},
    });
  }
  for (const [code, text] of DISCLOSURES) {
    await db.disclosureText.upsert({
      where: { code_version: { code, version: 1 } },
      create: { code, version: 1, body: en(text) },
      update: {},
    });
  }
  for (const [key, value] of Object.entries(PRICING_ROWS)) {
    await db.pricingSetting.upsert({
      where: { key },
      create: { key, value },
      update: {},
    });
  }
  await db.appConfig.upsert({
    where: { key: "grievance_officer" },
    create: { key: "grievance_officer", value: { email: supportEmail } },
    update: {},
  });
}
