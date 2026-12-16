/** Rule-based match of a talent and a post (pure). Never computed for minors. */

export interface MatchListing {
  type: "COLLAB" | "CASTING";
  categoryCodes: string[];
  cityIds: number[];
  isRemote: boolean;
  languageCodes: string[];
  nicheCodes: string[];
  followerMin: number | null;
  followerMax: number | null;
  roles: {
    gender: string | null;
    ageMin: number | null;
    ageMax: number | null;
  }[];
}

export interface MatchTalent {
  isMinor: boolean;
  categoryCodes: string[];
  cityId: number | null;
  languageCodes: string[];
  nicheCodes: string[];
  followersTotal: number;
  gender: string | null;
  screenAgeMin: number | null;
  screenAgeMax: number | null;
}

const overlaps = (a: string[], b: string[]) => a.some((x) => b.includes(x));

interface Criterion {
  points: number;
  counts: boolean;
  met: boolean;
}

function collabCriteria(l: MatchListing, t: MatchTalent): Criterion[] {
  return [
    {
      points: 10,
      counts: l.nicheCodes.length > 0,
      met: overlaps(l.nicheCodes, t.nicheCodes),
    },
    {
      points: 10,
      counts: l.followerMin !== null || l.followerMax !== null,
      met:
        t.followersTotal >= (l.followerMin ?? 0) &&
        t.followersTotal <= (l.followerMax ?? Number.POSITIVE_INFINITY),
    },
  ];
}

function castingCriteria(l: MatchListing, t: MatchTalent): Criterion[] {
  const { screenAgeMin: min, screenAgeMax: max } = t;
  return [
    {
      points: 10,
      counts: l.roles.some((r) => r.gender !== null),
      met: l.roles.some((r) => r.gender === null || r.gender === t.gender),
    },
    {
      points: 10,
      counts: l.roles.some((r) => r.ageMin !== null || r.ageMax !== null),
      met:
        min !== null &&
        max !== null &&
        l.roles.some((r) => (r.ageMin ?? 0) <= max && (r.ageMax ?? 200) >= min),
    },
  ];
}

/** 0 to 100, or null when nothing can be compared. */
export function matchPercent(
  listing: MatchListing,
  talent: MatchTalent,
): number | null {
  if (talent.isMinor) return null;
  const criteria: Criterion[] = [
    {
      points: 40,
      counts: listing.categoryCodes.length > 0,
      met: overlaps(listing.categoryCodes, talent.categoryCodes),
    },
    {
      points: 20,
      counts: listing.isRemote || listing.cityIds.length > 0,
      met:
        listing.isRemote ||
        (talent.cityId !== null && listing.cityIds.includes(talent.cityId)),
    },
    {
      points: 20,
      counts: listing.languageCodes.length > 0,
      met: overlaps(listing.languageCodes, talent.languageCodes),
    },
    ...(listing.type === "COLLAB"
      ? collabCriteria(listing, talent)
      : castingCriteria(listing, talent)),
  ].filter((c) => c.counts);
  const possible = criteria.reduce((n, c) => n + c.points, 0);
  if (possible === 0) return null;
  const earned = criteria.reduce((n, c) => n + (c.met ? c.points : 0), 0);
  return Math.round((100 * earned) / possible);
}
